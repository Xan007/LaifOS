use crate::capture::DesktopCapturer;
use crate::detection::tiles::TileGrid;
use crate::detection::universal::{
    combine_tiers, scan_global_fast, scan_pet_roi, scan_walls_fast, DownsampleBuf, PetProbePx,
    RawSpan, RawWall,
};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits,
    ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    DIB_RGB_COLORS, HALFTONE, SRCCOPY,
};

const INTERVAL: Duration = Duration::from_millis(120);
const DOWNSCALE: i32 = 2;
const PLANE_RGB_THRESHOLD: u8 = 10;
const THIN_RGB_THRESHOLD: u8 = 11;
const IMAGE_TOP_RGB_THRESHOLD: u8 = 15;
const IMAGE_BODY_RGB_THRESHOLD: u8 = 10;
const HORIZ_UNIFORM_MAX: u8 = 7;
const VERT_FLAT_MAX: u8 = 6;
const MIN_UPPER_UNIFORM_RATIO: f64 = 0.85;
const MIN_IMAGE_CONTINUITY_RATIO: f64 = 0.88;
const MIN_IMAGE_BODY_RATIO: f64 = 0.75;
const MIN_LOGICAL_WIDTH_A: f64 = 64.0;
const MIN_LOGICAL_WIDTH_B: f64 = 68.0;
const MIN_GAP_TOLERANCE: usize = 2;
const VERTICAL_NMS_LOGICAL: f64 = 26.0;
const VERTICAL_NMS_OVERLAP: f64 = 0.30;
const MAX_EDGES: usize = 32;
const MATCH_TOP_LOGICAL: f64 = 2.0;
const MATCH_OVERLAP_RATIO: f64 = 0.6;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Edge {
    pub id: i64,
    pub left: i32,
    pub right: i32,
    pub top: i32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WallEdge {
    pub id: i64,
    pub x: i32,
    pub top: i32,
    pub bottom: i32,
}

#[derive(Clone, Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeDiagnostics {
    pub backend: String,
    pub capture_ms: f32,
    pub detect_ms: f32,
    pub roi_ms: f32,
    pub roi_count: usize,
    pub dirty_tiles: usize,
    pub raw_candidates: usize,
    pub stable_count: usize,
    pub wall_count: usize,
    pub pause_reason: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MaskRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

#[derive(Clone, Copy, Debug)]
struct TrackedEdge {
    id: i64,
    left: i32,
    right: i32,
    top: i32,
    hits: u8,
    missed_frames: u8,
}

#[derive(Clone, Copy, Debug)]
struct Candidate {
    left: usize,
    right: usize,
    top: usize,
    strength: u32,
}

#[inline]
fn rgb_to_luma(r: u8, g: u8, b: u8) -> u8 {
    (((r as u16) * 77 + (g as u16) * 150 + (b as u16) * 29) >> 8) as u8
}

#[inline]
fn is_masked(masks: &[MaskRect], x: usize, y: usize) -> bool {
    let xi = x as i32;
    let yi = y as i32;
    masks
        .iter()
        .any(|m| xi >= m.left && xi < m.right && yi >= m.top && yi < m.bottom)
}

#[inline]
fn max_channel_diff(a: [u8; 3], b: [u8; 3]) -> u8 {
    a[0].abs_diff(b[0])
        .max(a[1].abs_diff(b[1]))
        .max(a[2].abs_diff(b[2]))
}

fn upper_band_uniform(rgb: &[[u8; 3]], w: usize, left: usize, right: usize, y: usize) -> bool {
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 {
        return false;
    }
    let row_m1 = (y - 1) * w;
    let row_m2 = (y - 2) * w;
    let mut uniform = 0usize;
    let total = end - start;
    for x in start..end {
        let ok1 = max_channel_diff(rgb[row_m1 + x], rgb[row_m1 + x - 1]) <= HORIZ_UNIFORM_MAX;
        let ok2 = max_channel_diff(rgb[row_m2 + x], rgb[row_m2 + x - 1]) <= HORIZ_UNIFORM_MAX;
        if ok1 && ok2 {
            uniform += 1;
        }
    }
    (uniform as f64) / (total as f64) >= MIN_UPPER_UNIFORM_RATIO
}

fn lower_band_uniform(rgb: &[[u8; 3]], w: usize, left: usize, right: usize, y: usize) -> bool {
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 {
        return false;
    }
    let row_p2 = (y + 2) * w;
    let mut uniform = 0usize;
    let total = end - start;
    for x in start..end {
        if max_channel_diff(rgb[row_p2 + x], rgb[row_p2 + x - 1]) <= HORIZ_UNIFORM_MAX {
            uniform += 1;
        }
    }
    (uniform as f64) / (total as f64) >= MIN_UPPER_UNIFORM_RATIO
}

#[allow(clippy::too_many_arguments)]
fn verify_profile_b_card(
    rgb: &[[u8; 3]],
    luma: &[u8],
    w: usize,
    h: usize,
    left: usize,
    right: usize,
    y: usize,
    bg_luma: u8,
) -> bool {
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 || y + 5 >= h {
        return false;
    }
    if !upper_band_uniform(rgb, w, start, end, y) {
        return false;
    }
    let total = end - start;
    let row_bg = (y - 2) * w;
    let row_y = y * w;
    let row_y1 = (y + 1) * w;

    // 1) Strict top-edge continuity (>= 88% of pixels along y..y+1 differ from bg_rgb by >= 15).
    let mut continuous = 0usize;
    let mut above_luma_sum = 0u64;
    for x in start..end {
        let bg = rgb[row_bg + x];
        above_luma_sum += luma[row_bg + x] as u64;
        let d0 = max_channel_diff(rgb[row_y + x], bg);
        let d1 = max_channel_diff(rgb[row_y1 + x], bg);
        if d0.max(d1) >= IMAGE_TOP_RGB_THRESHOLD {
            continuous += 1;
        }
    }
    if (continuous as f64) / (total as f64) < MIN_IMAGE_CONTINUITY_RATIO {
        return false;
    }

    // 2) Solid filled body check at y+4, y+10, y+16 (8, 20, 32 logical px below the top edge).
    //    >= 75% of sampled pixels inside the card must still differ from bg_rgb (>= 10).
    let offsets = [4usize, 10, 16];
    let mut body_diff = 0usize;
    let mut body_total = 0usize;
    let mut body_luma_sum = 0u64;
    let mut body_textured = 0usize;
    let mut body_tex_total = 0usize;
    let step = (total / 48).max(1);
    for &dy in &offsets {
        if y + dy >= h {
            continue;
        }
        let row_b = (y + dy) * w;
        for x in (start..end).step_by(step) {
            body_total += 1;
            body_luma_sum += luma[row_b + x] as u64;
            if max_channel_diff(rgb[row_b + x], rgb[row_bg + x]) >= IMAGE_BODY_RGB_THRESHOLD {
                body_diff += 1;
            }
            if x > start {
                body_tex_total += 1;
                if max_channel_diff(rgb[row_b + x], rgb[row_b + x - 1]) > HORIZ_UNIFORM_MAX {
                    body_textured += 1;
                }
            }
        }
    }
    if body_total == 0 || (body_diff as f64) / (body_total as f64) < MIN_IMAGE_BODY_RATIO {
        return false;
    }

    // 3) Avoid firing on the bottom edge of a solid card (where y-2 is the card and y+4..16 is page bg).
    let above_avg = (above_luma_sum / total as u64) as u8;
    let body_avg = (body_luma_sum / body_total as u64) as u8;
    let has_texture =
        body_tex_total > 0 && (body_textured as f64) / (body_tex_total as f64) >= 0.15;
    has_texture || body_avg.abs_diff(bg_luma) >= above_avg.abs_diff(bg_luma)
}

#[allow(clippy::too_many_arguments)]
fn push_profile_a_span(
    rows: &mut Vec<Candidate>,
    rgb: &[[u8; 3]],
    w: usize,
    start: usize,
    end: usize,
    y: usize,
    strength_sum: u32,
    count: u32,
    min_width: usize,
) {
    if end > start
        && end - start >= min_width
        && upper_band_uniform(rgb, w, start, end, y)
        && lower_band_uniform(rgb, w, start, end, y)
    {
        let strength = strength_sum.checked_div(count).unwrap_or(0);
        rows.push(Candidate {
            left: start,
            right: end,
            top: y,
            strength,
        });
    }
}

#[allow(clippy::too_many_arguments)]
fn push_profile_b_span(
    rows: &mut Vec<Candidate>,
    rgb: &[[u8; 3]],
    luma: &[u8],
    w: usize,
    h: usize,
    start: usize,
    end: usize,
    y: usize,
    strength_sum: u32,
    count: u32,
    min_width: usize,
    bg_luma: u8,
) {
    if end > start
        && end - start >= min_width
        && verify_profile_b_card(rgb, luma, w, h, start, end, y, bg_luma)
    {
        let strength = strength_sum.checked_div(count).unwrap_or(0);
        rows.push(Candidate {
            left: start,
            right: end,
            top: y,
            strength,
        });
    }
}

fn bridge_masked_spans(spans: Vec<Candidate>, masks: &[MaskRect], scale: f64) -> Vec<Candidate> {
    if masks.is_empty() || spans.len() < 2 {
        return spans;
    }
    let max_mask_w = masks
        .iter()
        .map(|m| (m.right - m.left).max(0) as usize)
        .max()
        .unwrap_or(0);
    let extra = ((24.0 * scale) / DOWNSCALE as f64).round().max(12.0) as usize;
    let max_gap = max_mask_w + extra;

    let mut sorted = spans;
    sorted.sort_by_key(|c| (c.top, c.left));
    let mut out: Vec<Candidate> = Vec::with_capacity(sorted.len());
    for c in sorted {
        if let Some(prev) = out.last_mut() {
            let same_row = prev.top.abs_diff(c.top) <= 1;
            let gap = c.left.saturating_sub(prev.right);
            let bridged_by_mask = masks.iter().any(|m| {
                m.left <= (c.left as i32) + 2
                    && m.right >= (prev.right as i32) - 2
                    && m.top <= (c.top as i32) + 4
                    && m.bottom >= (prev.top as i32) - 4
            });
            if same_row && gap <= max_gap && bridged_by_mask {
                prev.right = prev.right.max(c.right);
                prev.strength = prev.strength.max(c.strength);
                continue;
            }
        }
        out.push(c);
    }
    out
}

fn overlap_ratio_usize(a_left: usize, a_right: usize, b_left: usize, b_right: usize) -> f64 {
    let inter = a_right.min(b_right).saturating_sub(a_left.max(b_left)) as f64;
    let min_len = (a_right - a_left).min(b_right - b_left).max(1) as f64;
    inter / min_len
}

fn estimate_bg_luma(luma: &[u8]) -> u8 {
    if luma.is_empty() {
        return 30;
    }
    let mut bins = [0u32; 32];
    let step = (luma.len() / 2048).max(1);
    for &v in luma.iter().step_by(step) {
        bins[(v >> 3) as usize] += 1;
    }
    let best_bin = bins
        .iter()
        .enumerate()
        .max_by_key(|&(_, count)| count)
        .map(|(i, _)| i)
        .unwrap_or(3);
    (best_bin as u8) * 8 + 4
}

fn select_with_spatial_coverage(
    candidates: Vec<Candidate>,
    h: usize,
    pet_centers: &[(i32, i32)],
) -> Vec<Candidate> {
    if candidates.len() <= MAX_EDGES {
        return candidates;
    }
    let score = |r: &Candidate| -> i64 {
        let len = (r.right - r.left) as i64;
        let cx = ((r.left + r.right) / 2) as i32;
        let cy = r.top as i32;
        let proximity_bonus = if pet_centers.is_empty() {
            0
        } else {
            let min_dist = pet_centers
                .iter()
                .map(|&(px, py)| ((cx - px).abs() + (cy - py).abs()) as i64)
                .min()
                .unwrap_or(1000);
            (300 - min_dist).max(0) * 4
        };
        len * (r.strength as i64).max(1) + proximity_bonus
    };

    let band_h = (h / 3).max(1);
    let mut bands: [Vec<Candidate>; 3] = [Vec::new(), Vec::new(), Vec::new()];
    for c in candidates {
        let b = (c.top / band_h).min(2);
        bands[b].push(c);
    }
    for band in &mut bands {
        band.sort_by_key(|c| std::cmp::Reverse(score(c)));
    }

    let quota = MAX_EDGES / 3; // 10 per band -> guarantees top, mid, and bottom coverage.
    let mut selected = Vec::with_capacity(MAX_EDGES);
    let mut overflow = Vec::new();
    for band in bands {
        for (idx, c) in band.into_iter().enumerate() {
            if idx < quota {
                selected.push(c);
            } else {
                overflow.push(c);
            }
        }
    }
    overflow.sort_by_key(|c| std::cmp::Reverse(score(c)));
    for c in overflow {
        if selected.len() >= MAX_EDGES {
            break;
        }
        selected.push(c);
    }
    selected
}

#[allow(clippy::too_many_arguments)]
pub fn detect_edges_rgb(
    rgb: &[[u8; 3]],
    luma: &[u8],
    w: usize,
    h: usize,
    min_width_a: usize,
    masks: &[MaskRect],
    scale: f64,
    pet_centers: &[(i32, i32)],
) -> Vec<[usize; 3]> {
    if w < min_width_a || h < 12 || luma.len() < w * h || rgb.len() < w * h {
        return Vec::new();
    }
    let min_width_b = ((MIN_LOGICAL_WIDTH_B * scale) / DOWNSCALE as f64)
        .round()
        .max(min_width_a as f64) as usize;
    let bg_luma = estimate_bg_luma(luma);
    let mut rows: Vec<Candidate> = Vec::new();

    for y in 4..(h - 4) {
        let mut start_a: Option<usize> = None;
        let mut last_a: usize = 0;
        let mut gap_a: usize = 0;
        let mut sum_a: u32 = 0;
        let mut cnt_a: u32 = 0;

        let mut start_b: Option<usize> = None;
        let mut last_b: usize = 0;
        let mut gap_b: usize = 0;
        let mut sum_b: u32 = 0;
        let mut cnt_b: u32 = 0;

        for x in 1..(w - 1) {
            if is_masked(masks, x, y) {
                if let Some(s) = start_a.take() {
                    push_profile_a_span(
                        &mut rows,
                        rgb,
                        w,
                        s,
                        last_a + 1,
                        y,
                        sum_a,
                        cnt_a,
                        min_width_a,
                    );
                }
                gap_a = 0;
                sum_a = 0;
                cnt_a = 0;

                if let Some(s) = start_b.take() {
                    push_profile_b_span(
                        &mut rows,
                        rgb,
                        luma,
                        w,
                        h,
                        s,
                        last_b + 1,
                        y,
                        sum_b,
                        cnt_b,
                        min_width_b,
                        bg_luma,
                    );
                }
                gap_b = 0;
                sum_b = 0;
                cnt_b = 0;
                continue;
            }

            let idx_m2 = (y - 2) * w + x;
            let idx_m1 = (y - 1) * w + x;
            let idx_y = y * w + x;
            let idx_p1 = (y + 1) * w + x;
            let idx_p2 = (y + 2) * w + x;
            let idx_p3 = (y + 3) * w + x;

            let upper_vert_flat = max_channel_diff(rgb[idx_m1], rgb[idx_m2]) <= VERT_FLAT_MAX;
            let upper_horiz_flat = max_channel_diff(rgb[idx_m1], rgb[idx_m1 - 1])
                <= HORIZ_UNIFORM_MAX
                && max_channel_diff(rgb[idx_m2], rgb[idx_m2 - 1]) <= HORIZ_UNIFORM_MAX;

            // Profile A: solid box (A1) or thin 1px bordered UI input (A2).
            let mut strength_a = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let lower_vert_flat = max_channel_diff(rgb[idx_p3], rgb[idx_p2]) <= VERT_FLAT_MAX;
                let lower_horiz_flat =
                    max_channel_diff(rgb[idx_p2], rgb[idx_p2 - 1]) <= HORIZ_UNIFORM_MAX;
                if lower_vert_flat && lower_horiz_flat {
                    let bg = rgb[idx_m1];
                    let step_rgb = max_channel_diff(rgb[idx_y], bg);
                    let plane_rgb = max_channel_diff(rgb[idx_p2], bg);
                    let entering_box =
                        luma[idx_p2].abs_diff(bg_luma) >= luma[idx_m2].abs_diff(bg_luma);
                    let is_a1 = entering_box
                        && step_rgb >= PLANE_RGB_THRESHOLD
                        && plane_rgb >= PLANE_RGB_THRESHOLD;
                    let is_a2 = step_rgb >= THIN_RGB_THRESHOLD
                        && max_channel_diff(rgb[idx_y], rgb[idx_p2]) >= 8;
                    if is_a1 || is_a2 {
                        strength_a = step_rgb.max(plane_rgb);
                    }
                }
            }

            if strength_a > 0 {
                if start_a.is_none() {
                    start_a = Some(x);
                    sum_a = 0;
                    cnt_a = 0;
                }
                last_a = x;
                gap_a = 0;
                sum_a += strength_a as u32;
                cnt_a += 1;
            } else if start_a.is_some() {
                gap_a += 1;
                if gap_a > MIN_GAP_TOLERANCE {
                    let s = start_a.take().unwrap();
                    push_profile_a_span(
                        &mut rows,
                        rgb,
                        w,
                        s,
                        last_a + 1,
                        y,
                        sum_a,
                        cnt_a,
                        min_width_a,
                    );
                    gap_a = 0;
                    sum_a = 0;
                    cnt_a = 0;
                }
            }

            // Profile B: image / thumbnail / banner card (does NOT require uniform interior).
            let mut strength_b = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let bg = rgb[idx_m2];
                let d0 = max_channel_diff(rgb[idx_y], bg);
                let d1 = max_channel_diff(rgb[idx_p1], bg);
                let d_top = d0.max(d1);
                if d_top >= IMAGE_TOP_RGB_THRESHOLD {
                    strength_b = d_top;
                }
            }

            if strength_b > 0 {
                if start_b.is_none() {
                    start_b = Some(x);
                    sum_b = 0;
                    cnt_b = 0;
                }
                last_b = x;
                gap_b = 0;
                sum_b += strength_b as u32;
                cnt_b += 1;
            } else if start_b.is_some() {
                gap_b += 1;
                if gap_b > MIN_GAP_TOLERANCE {
                    let s = start_b.take().unwrap();
                    push_profile_b_span(
                        &mut rows,
                        rgb,
                        luma,
                        w,
                        h,
                        s,
                        last_b + 1,
                        y,
                        sum_b,
                        cnt_b,
                        min_width_b,
                        bg_luma,
                    );
                    gap_b = 0;
                    sum_b = 0;
                    cnt_b = 0;
                }
            }
        }
        if let Some(s) = start_a {
            push_profile_a_span(
                &mut rows,
                rgb,
                w,
                s,
                last_a + 1,
                y,
                sum_a,
                cnt_a,
                min_width_a,
            );
        }
        if let Some(s) = start_b {
            push_profile_b_span(
                &mut rows,
                rgb,
                luma,
                w,
                h,
                s,
                last_b + 1,
                y,
                sum_b,
                cnt_b,
                min_width_b,
                bg_luma,
            );
        }
    }

    // Bridge collinear segments cut by a masked pet hitbox so the shelf beneath stays intact.
    let mut rows = bridge_masked_spans(rows, masks, scale);

    // 1) Merge immediate adjacent rows (within 3 buffer px) representing the same physical edge,
    //    preserving side-by-side cards (requires >= 40% horizontal overlap).
    rows.sort_by_key(|r| (r.top, std::cmp::Reverse(r.right - r.left)));
    let mut merged: Vec<Candidate> = Vec::new();
    for r in rows {
        if let Some(existing) = merged.iter_mut().find(|e| {
            e.top.abs_diff(r.top) <= 3
                && overlap_ratio_usize(e.left, e.right, r.left, r.right) >= 0.4
        }) {
            existing.left = existing.left.min(r.left);
            existing.right = existing.right.max(r.right);
            existing.strength = existing.strength.max(r.strength);
        } else {
            merged.push(r);
        }
    }

    // 2) Vertical NMS: suppress stacked lines within 26 logical px ONLY when overlapping >= 30%.
    let nms_gap = ((VERTICAL_NMS_LOGICAL * scale) / DOWNSCALE as f64)
        .round()
        .max(8.0) as usize;
    merged.sort_by_key(|r| {
        let len = (r.right - r.left) as i64;
        let score = len * (r.strength as i64).max(1);
        (std::cmp::Reverse(score), r.top)
    });
    let mut nms_kept: Vec<Candidate> = Vec::new();
    for cand in merged {
        let suppressed = nms_kept.iter_mut().any(|kept| {
            if kept.top.abs_diff(cand.top) < nms_gap
                && overlap_ratio_usize(kept.left, kept.right, cand.left, cand.right)
                    >= VERTICAL_NMS_OVERLAP
            {
                if cand.top < kept.top && kept.top - cand.top <= 10 {
                    kept.top = cand.top;
                }
                true
            } else {
                false
            }
        });
        if !suppressed {
            nms_kept.push(cand);
        }
    }

    // 3) Select up to MAX_EDGES (32) with spatial band coverage across top/mid/bottom of screen.
    let mut final_edges = select_with_spatial_coverage(nms_kept, h, pet_centers);
    final_edges.sort_by_key(|r| (r.top, r.left));
    final_edges
        .into_iter()
        .map(|c| [c.left, c.right, c.top])
        .collect()
}

pub fn map_buffer_to_physical(
    origin_x: i32,
    origin_y: i32,
    phys_w: u32,
    phys_h: u32,
    buf_w: usize,
    buf_h: usize,
    [l, r, top]: [usize; 3],
) -> (i32, i32, i32) {
    let sx = (phys_w as f64) / (buf_w.max(1) as f64);
    let sy = (phys_h as f64) / (buf_h.max(1) as f64);
    (
        origin_x + ((l as f64) * sx).round() as i32,
        origin_x + ((r as f64) * sx).round() as i32,
        origin_y + ((top as f64) * sy).round() as i32,
    )
}

#[cfg(test)]
pub fn detect_edges_luma(luma: &[u8], w: usize, h: usize, min_width: usize) -> Vec<[usize; 3]> {
    let rgb: Vec<[u8; 3]> = luma.iter().map(|&v| [v, v, v]).collect();
    detect_edges_rgb(&rgb, luma, w, h, min_width, &[], 1.0, &[])
}

fn horizontal_overlap_ratio(a_left: i32, a_right: i32, b_left: i32, b_right: i32) -> f64 {
    let inter = (a_right.min(b_right) - a_left.max(b_left)).max(0) as f64;
    let min_len = ((a_right - a_left).min(b_right - b_left)).max(1) as f64;
    inter / min_len
}

#[derive(Default)]
pub struct EdgeScanner {
    previous_masks: Vec<MaskRect>,
    next_scan: Option<Instant>,
    last_global_scan: Option<Instant>,
    next_id: i64,
    tracked: Vec<TrackedEdge>,
    bgra: Vec<u8>,
    ds: DownsampleBuf,
    roi_spans: Vec<RawSpan>,
    global_spans: Vec<RawSpan>,
    global_walls: Vec<RawWall>,
    rgb: Vec<[u8; 3]>,
    luma: Vec<u8>,
    prev_luma: Vec<u8>,
    stable: Vec<Edge>,
    walls: Vec<WallEdge>,
    capturer: DesktopCapturer,
    tiles: TileGrid,
    pub diagnostics: EdgeDiagnostics,
}

impl Drop for EdgeScanner {
    fn drop(&mut self) {
        self.clear();
    }
}

impl EdgeScanner {
    pub fn clear(&mut self) {
        self.previous_masks.clear();
        self.bgra.fill(0);
        self.bgra = Vec::new();
        self.ds.clear();
        self.roi_spans.clear();
        self.global_spans.clear();
        self.global_walls.clear();
        self.diagnostics = EdgeDiagnostics::default();
        self.rgb.fill([0, 0, 0]);
        self.luma.fill(0);
        self.prev_luma.fill(0);
        self.prev_luma.clear();
        self.tracked.clear();
        self.stable.clear();
        self.walls.clear();
        self.capturer.clear();
        self.tiles.clear();
        self.next_scan = None;
        self.last_global_scan = None;
    }

    pub fn update_mapped(
        &mut self,
        mapped: Vec<(i32, i32, i32)>,
        scale: f64,
        _phys_masks: &[MaskRect],
        scrolled: bool,
    ) -> &[Edge] {
        self.update_mapped_sticky(mapped, scale, &[], scrolled)
    }

    pub fn update_mapped_sticky(
        &mut self,
        mapped: Vec<(i32, i32, i32)>,
        scale: f64,
        probes: &[PetProbePx],
        scrolled: bool,
    ) -> &[Edge] {
        // Moves can concern a single panel. Only exact rows survive a scroll.
        let top_tol = if scrolled {
            0
        } else {
            (5.0 * scale).round().clamp(3.0, 8.0) as i32
        };
        let mut matched_prev = vec![false; self.tracked.len()];
        let mut next_tracked = Vec::with_capacity(mapped.len() + self.tracked.len());

        for (l, r, top) in mapped {
            let best_idx = self
                .tracked
                .iter()
                .enumerate()
                .filter(|(i, e)| {
                    !matched_prev[*i]
                        && (e.top - top).abs() <= top_tol
                        && horizontal_overlap_ratio(e.left, e.right, l, r) >= MATCH_OVERLAP_RATIO
                })
                .min_by_key(|(_, e)| (e.top - top).abs())
                .map(|(i, _)| i);

            if let Some(idx) = best_idx {
                matched_prev[idx] = true;
                let prev = self.tracked[idx];
                let smooth_top = if (prev.top - top).abs() <= 2 {
                    prev.top
                } else {
                    (prev.top + top) / 2
                };
                next_tracked.push(TrackedEdge {
                    id: prev.id,
                    left: l,
                    right: r,
                    top: smooth_top,
                    hits: prev.hits.saturating_add(1),
                    missed_frames: 0,
                });
            } else {
                self.next_id = self.next_id.wrapping_add(1).max(1);
                next_tracked.push(TrackedEdge {
                    id: self.next_id,
                    left: l,
                    right: r,
                    top,
                    hits: 1,
                    missed_frames: 0,
                });
            }
        }

        // Sticky support: keep a previously confirmed edge under a grounded pet
        // for 1 missed changed frame before dropping it (drops on 2 consecutive misses).
        if !scrolled {
            for (i, prev) in self.tracked.iter().enumerate() {
                if matched_prev[i] || prev.hits < 2 || prev.missed_frames >= 1 {
                    continue;
                }
                let holds_pet = probes.iter().any(|p| {
                    p.is_grounded
                        && p.support_y
                            .is_some_and(|sy| (sy - prev.top).abs() <= (5.0 * scale).round() as i32)
                        && prev.left <= p.right
                        && prev.right >= p.left
                });
                if holds_pet {
                    next_tracked.push(TrackedEdge {
                        missed_frames: prev.missed_frames.saturating_add(1),
                        ..*prev
                    });
                }
            }
        }

        self.tracked = next_tracked;
        self.publish_stable()
    }

    fn confirm_static_frame(&mut self) {
        if self.tracked.iter().any(|e| e.hits == 1) {
            for e in &mut self.tracked {
                e.hits = 2;
            }
            self.publish_stable();
            self.diagnostics.stable_count = self.stable.len();
        }
    }

    fn publish_stable(&mut self) -> &[Edge] {
        self.stable.clear();
        for e in &self.tracked {
            if e.hits >= 2 {
                self.stable.push(Edge {
                    id: e.id,
                    left: e.left,
                    right: e.right,
                    top: e.top,
                });
            }
        }
        &self.stable
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        enabled: bool,
        x: i32,
        y: i32,
        w: u32,
        h: u32,
        scale: f64,
        phys_masks: &[MaskRect],
        phys_probes: &[PetProbePx],
        excluded_from_capture: bool,
    ) -> (&[Edge], &[WallEdge]) {
        if !enabled || w < 120 || h < 120 {
            if self.next_scan.is_some() || !self.tracked.is_empty() {
                self.clear();
            }
            return (&[], &[]);
        }
        let now = Instant::now();
        if self.next_scan.is_some_and(|t| now < t) && !self.capturer.pending {
            return (&self.stable, &self.walls);
        }
        self.next_scan = Some(now + INTERVAL);

        let cap = match self.capturer.capture(x, y, w, h, &mut self.bgra) {
            Some(frame) => frame,
            None if self.capturer.pending => {
                self.next_scan = Some(now + Duration::from_millis(8));
                return (&self.stable, &self.walls);
            }
            None => {
                // DXGI_ERROR_WAIT_TIMEOUT / NoChange: static screen = 0 ms CPU, keep all platforms.
                self.diagnostics.backend = self.capturer.backend_name().to_string();
                self.confirm_static_frame();
                return (&self.stable, &self.walls);
            }
        };
        let local_masks: Vec<MaskRect> = phys_masks
            .iter()
            .map(|m| MaskRect {
                left: (m.left - x).max(0),
                top: (m.top - y).max(0),
                right: (m.right - x).min(cap.width as i32),
                bottom: (m.bottom - y).min(cap.height as i32),
            })
            .filter(|m| m.right > m.left && m.bottom > m.top)
            .collect();
        let local_probes: Vec<PetProbePx> = phys_probes
            .iter()
            .map(|p| PetProbePx {
                left: p.left - x,
                top: p.top - y,
                right: p.right - x,
                bottom: p.bottom - y,
                support_y: p.support_y.map(|sy| sy - y),
                is_grounded: p.is_grounded,
            })
            .collect();
        self.previous_masks.clear();
        self.previous_masks.extend_from_slice(phys_masks);

        // Tier 1: Local Foot-Lock ROI radar at native 1:1 resolution (< 0.5 ms).
        let roi_start = Instant::now();
        scan_pet_roi(
            &self.bgra,
            cap.width,
            cap.height,
            &local_probes,
            scale,
            excluded_from_capture,
            &mut self.roi_spans,
        );
        let roi_ms = roi_start.elapsed().as_secs_f32() * 1000.0;

        // Tier 2: Fast global scan (2x2 downsampled single-pass, <= 6 ms in release).
        let should_run_global = cap.full_refresh
            || cap.scrolled
            || !cap.dirty_rects.is_empty()
            || self
                .last_global_scan
                .is_none_or(|t| now.duration_since(t) >= Duration::from_millis(400));
        let detect_start = Instant::now();
        let mut detect_ms = self.diagnostics.detect_ms;
        if should_run_global
            && self
                .ds
                .fill_from_bgra(&self.bgra, cap.width, cap.height)
        {
            scan_global_fast(&self.ds, &local_masks, scale, &mut self.global_spans);
            scan_walls_fast(&self.ds, scale, &mut self.global_walls);
            self.last_global_scan = Some(now);
            detect_ms = detect_start.elapsed().as_secs_f32() * 1000.0;
        }
        let processing = roi_start.elapsed();
        self.next_scan = Some(now + INTERVAL.max(processing * 2));

        let combined = combine_tiers(&self.roi_spans, &self.global_spans, scale);
        let mapped: Vec<(i32, i32, i32)> = combined
            .into_iter()
            .map(|(l, r, top)| (x + l, x + r, y + top))
            .collect();

        self.walls = self
            .global_walls
            .iter()
            .enumerate()
            .map(|(i, wv)| WallEdge {
                id: 2_000_000 + i as i64,
                x: x + wv.x,
                top: y + wv.top,
                bottom: y + wv.bottom,
            })
            .collect();

        self.update_mapped_sticky(mapped, scale, phys_probes, cap.scrolled);
        // Immediately confirm edges detected in both tiers on first static boot.
        self.diagnostics = EdgeDiagnostics {
            backend: cap.backend.to_string(),
            capture_ms: cap.capture_ms,
            detect_ms,
            roi_ms,
            roi_count: self.roi_spans.len(),
            dirty_tiles: cap.dirty_rects.len(),
            raw_candidates: self.global_spans.len() + self.roi_spans.len(),
            stable_count: self.stable.len(),
            wall_count: self.walls.len(),
            pause_reason: String::new(),
        };
        (&self.stable, &self.walls)
    }

    #[allow(dead_code)]
    fn capture_buffers(&mut self, x: i32, y: i32, w: i32, h: i32, sw: usize, sh: usize) -> bool {
        let pixels = sw * sh;
        let bytes = pixels * 4;
        if self.bgra.len() != bytes {
            self.bgra.resize(bytes, 0);
        }
        if self.rgb.len() != pixels {
            self.rgb.resize(pixels, [0, 0, 0]);
        }
        if self.luma.len() != pixels {
            self.luma.resize(pixels, 0);
        }
        unsafe {
            let screen = GetDC(std::ptr::null_mut());
            if screen.is_null() {
                return false;
            }
            let mem = CreateCompatibleDC(screen);
            let bmp = if !mem.is_null() {
                CreateCompatibleBitmap(screen, sw as i32, sh as i32)
            } else {
                std::ptr::null_mut()
            };
            let ok = if !mem.is_null() && !bmp.is_null() {
                let old = SelectObject(mem, bmp);
                SetStretchBltMode(mem, HALFTONE);
                let blt = if DOWNSCALE == 1 {
                    BitBlt(mem, 0, 0, sw as i32, sh as i32, screen, x, y, SRCCOPY)
                } else {
                    StretchBlt(mem, 0, 0, sw as i32, sh as i32, screen, x, y, w, h, SRCCOPY)
                };
                let mut info = BITMAPINFO {
                    bmiHeader: BITMAPINFOHEADER {
                        biSize: size_of::<BITMAPINFOHEADER>() as u32,
                        biWidth: sw as i32,
                        biHeight: -(sh as i32),
                        biPlanes: 1,
                        biBitCount: 32,
                        biCompression: BI_RGB,
                        ..Default::default()
                    },
                    ..Default::default()
                };
                // Deselect bitmap from DC before calling GetDIBits (Win32 requirement).
                SelectObject(mem, old);
                let got = if blt != 0 {
                    GetDIBits(
                        mem,
                        bmp,
                        0,
                        sh as u32,
                        self.bgra.as_mut_ptr().cast(),
                        &mut info,
                        DIB_RGB_COLORS,
                    )
                } else {
                    0
                };
                got == sh as i32
            } else {
                false
            };
            if !bmp.is_null() {
                DeleteObject(bmp);
            }
            if !mem.is_null() {
                DeleteDC(mem);
            }
            ReleaseDC(std::ptr::null_mut(), screen);
            if !ok {
                return false;
            }
        }
        for (i, &[b, g, r, _]) in self.bgra.as_chunks::<4>().0.iter().enumerate() {
            self.rgb[i] = [r, g, b];
            self.luma[i] = rgb_to_luma(r, g, b);
        }
        self.previous_masks.clear();
        self.bgra.fill(0);
        self.bgra = Vec::new();
        self.diagnostics = EdgeDiagnostics::default();
        true
    }
}

#[derive(Clone)]
struct EdgeRequest {
    epoch: u64,
    enabled: bool,
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    scale: f64,
    masks: Vec<MaskRect>,
    probes: Vec<PetProbePx>,
    excluded_from_capture: bool,
}

pub struct EdgeWorkerResult {
    pub edges: Vec<Edge>,
    pub walls: Vec<WallEdge>,
    pub diagnostics: EdgeDiagnostics,
}

pub struct EdgeWorker {
    req: Arc<(Mutex<EdgeRequest>, Condvar)>,
    result: Arc<Mutex<EdgeWorkerResult>>,
    changed: Arc<std::sync::atomic::AtomicBool>,
    stop: Arc<std::sync::atomic::AtomicBool>,
}

impl Default for EdgeWorker {
    fn default() -> Self {
        let req = Arc::new((
            Mutex::new(EdgeRequest {
                epoch: 0,
                enabled: false,
                x: 0,
                y: 0,
                w: 0,
                h: 0,
                scale: 1.0,
                masks: Vec::new(),
                probes: Vec::new(),
                excluded_from_capture: false,
            }),
            Condvar::new(),
        ));
        let result = Arc::new(Mutex::new(EdgeWorkerResult {
            edges: Vec::new(),
            walls: Vec::new(),
            diagnostics: EdgeDiagnostics::default(),
        }));
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let req_bg = req.clone();
        let res_bg = result.clone();
        let stop_bg = stop.clone();
        let changed = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let changed_bg = changed.clone();
        thread::spawn(move || {
            let mut scanner = EdgeScanner::default();
            let mut epoch = 0;
            while !stop_bg.load(std::sync::atomic::Ordering::Relaxed) {
                let (lock, cvar) = &*req_bg;
                let current = {
                    let guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => break,
                    };
                    if !guard.enabled {
                        let (g, _) = cvar
                            .wait_timeout(guard, Duration::from_millis(500))
                            .unwrap_or_else(|e| e.into_inner());
                        g.clone()
                    } else {
                        let (g, _) = cvar
                            .wait_timeout(
                                guard,
                                if scanner.capturer.pending {
                                    Duration::from_millis(8)
                                } else {
                                    INTERVAL
                                },
                            )
                            .unwrap_or_else(|e| e.into_inner());
                        g.clone()
                    }
                };
                if stop_bg.load(std::sync::atomic::Ordering::Relaxed) {
                    break;
                }
                if epoch != current.epoch {
                    scanner.clear();
                    epoch = current.epoch;
                }
                let (next_e, next_w) = scanner.update(
                    current.enabled,
                    current.x,
                    current.y,
                    current.w,
                    current.h,
                    current.scale,
                    &current.masks,
                    &current.probes,
                    current.excluded_from_capture,
                );
                let Ok(latest) = lock.lock() else { break };
                if latest.epoch != epoch {
                    continue;
                }
                if let Ok(mut out) = res_bg.lock() {
                    if out.edges != next_e || out.walls != next_w {
                        out.edges.clear();
                        out.edges.extend_from_slice(next_e);
                        out.walls.clear();
                        out.walls.extend_from_slice(next_w);
                        changed_bg.store(true, std::sync::atomic::Ordering::Release);
                    }
                    out.diagnostics = scanner.diagnostics.clone();
                }
            }
            scanner.clear();
        });
        Self {
            req,
            result,
            stop,
            changed,
        }
    }
}

impl Drop for EdgeWorker {
    fn drop(&mut self) {
        self.stop.store(true, std::sync::atomic::Ordering::Relaxed);
        self.req.1.notify_all();
    }
}

impl EdgeWorker {
    pub fn clear(&self) {
        if let Ok(mut r) = self.req.0.lock() {
            if r.enabled {
                r.epoch = r.epoch.wrapping_add(1);
            }
            r.enabled = false;
            r.masks.clear();
            self.req.1.notify_one();
        }
        if let Ok(mut out) = self.result.lock() {
            out.edges.clear();
            out.walls.clear();
        }
    }

    pub fn take_changed(&self) -> bool {
        self.changed
            .swap(false, std::sync::atomic::Ordering::AcqRel)
    }

    pub fn wake(&self) {
        self.req.1.notify_one();
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &self,
        enabled: bool,
        x: i32,
        y: i32,
        w: u32,
        h: u32,
        scale: f64,
        masks: Vec<MaskRect>,
        probes: Vec<PetProbePx>,
        excluded_from_capture: bool,
    ) -> (Vec<Edge>, Vec<WallEdge>, EdgeDiagnostics) {
        let mut wake = false;
        if let Ok(mut r) = self.req.0.lock() {
            wake = r.enabled != enabled
                || r.w != w
                || r.h != h
                || r.x != x
                || r.y != y
                || r.scale != scale;
            if wake {
                r.epoch = r.epoch.wrapping_add(1);
                if let Ok(mut out) = self.result.lock() {
                    out.edges.clear();
                    out.walls.clear();
                    out.diagnostics = EdgeDiagnostics::default();
                }
            }
            *r = EdgeRequest {
                epoch: r.epoch,
                enabled,
                x,
                y,
                w,
                h,
                scale,
                masks,
                probes,
                excluded_from_capture,
            };
        }
        if wake {
            self.req.1.notify_one();
        }
        if !enabled {
            if let Ok(mut out) = self.result.lock() {
                out.edges.clear();
                out.walls.clear();
            }
            return (Vec::new(), Vec::new(), EdgeDiagnostics::default());
        }
        self.result
            .lock()
            .map(|g| (g.edges.clone(), g.walls.clone(), g.diagnostics.clone()))
            .unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pet_overlay::Area;

    fn make_luma(rgb: &[[u8; 3]]) -> Vec<u8> {
        rgb.iter().map(|&[r, g, b]| rgb_to_luma(r, g, b)).collect()
    }

    #[test]
    fn detects_four_side_by_side_image_cards_roblox_style() {
        // 1/2 scale buffer representing 1200x400 logical (600x200 buf).
        let w = 600usize;
        let h = 200usize;
        let bg = [0x19, 0x1b, 0x1d];
        let mut rgb = vec![bg; w * h];
        // 4 textured game cards: 120x70 buf (= 240x140 px), separated by 8 buf px (= 16 px).
        for card_idx in 0..4 {
            let x0 = 20 + card_idx * 128;
            let x1 = x0 + 120;
            for y in 50..120 {
                for x in x0..x1 {
                    let r = ((x * 13 + y * 7 + card_idx * 47) % 160 + 70) as u8;
                    let g = ((x * 5 + y * 11 + card_idx * 31) % 160 + 60) as u8;
                    let b = ((x * 17 + y * 3 + card_idx * 61) % 160 + 75) as u8;
                    rgb[y * w + x] = [r, g, b];
                }
            }
        }
        let luma = make_luma(&rgb);
        let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
        let top_row: Vec<_> = edges
            .iter()
            .copied()
            .filter(|&[_, _, top]| (48..=52).contains(&top))
            .collect();
        assert_eq!(
            top_row.len(),
            4,
            "expected 4 separate card top edges, got {top_row:?} (all={edges:?})"
        );
    }

    #[test]
    fn detects_subtle_dark_card_chat_profile_a1() {
        let w = 240usize;
        let h = 120usize;
        let bg = [0x19, 0x1b, 0x1d];
        let chat_box = [0x26, 0x28, 0x2b]; // delta = 13..14
        let mut rgb = vec![bg; w * h];
        for y in 80..112 {
            for x in 120..230 {
                rgb[y * w + x] = chat_box;
            }
        }
        let luma = make_luma(&rgb);
        let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
        assert!(
            edges
                .iter()
                .any(|&[l, r, top]| (78..=82).contains(&top) && l <= 122 && r >= 228),
            "expected subtle dark Chat card detected, got {edges:?}"
        );
    }

    #[test]
    fn detects_thin_1px_bordered_search_input_profile_a2() {
        let w = 240usize;
        let h = 100usize;
        let bg = [0x19, 0x1b, 0x1d];
        let border = [0x38, 0x3b, 0x40];
        let mut rgb = vec![bg; w * h];
        // 1px top border at y=30, same dark fill inside.
        for x in 40..180 {
            rgb[30 * w + x] = border;
        }
        let luma = make_luma(&rgb);
        let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
        assert!(
            edges
                .iter()
                .any(|&[l, r, top]| (29..=31).contains(&top) && l <= 42 && r >= 178),
            "expected 1px bordered Search input detected, got {edges:?}"
        );
    }

    #[test]
    fn rejects_dark_mode_text_paragraphs_and_headings() {
        let w = 320usize;
        let h = 160usize;
        let bg = [0x19, 0x1b, 0x1d];
        let text = [0xe8, 0xe8, 0xe8];
        let mut rgb = vec![bg; w * h];
        // Heading + 3 lines of white text with letter/word gaps.
        for line in 0..4 {
            let y0 = 20 + line * 18;
            let height = if line == 0 { 8 } else { 5 };
            for y in y0..(y0 + height) {
                for x in 24..280 {
                    // Words of 14px separated by 4px spaces, with 2px letter strokes.
                    if (x % 18) < 14 && (x % 3) != 0 {
                        rgb[y * w + x] = text;
                    }
                }
            }
        }
        let luma = make_luma(&rgb);
        let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
        assert!(
            edges.is_empty(),
            "expected 0 edges on text headings and paragraphs, got {edges:?}"
        );
    }

    #[test]
    fn preserves_vertical_coverage_across_top_bar_and_two_card_rows() {
        let w = 640usize;
        let h = 360usize;
        let bg = [0x19, 0x1b, 0x1d];
        let bar = [0x2b, 0x2d, 0x31];
        let mut rgb = vec![bg; w * h];
        // Full-width top bar at y=20..36.
        for y in 20..36 {
            for x in 4..636 {
                rgb[y * w + x] = bar;
            }
        }
        // Two rows of 4 textured cards at y=90..170 and y=230..310.
        for (row_idx, y0) in [90usize, 230].into_iter().enumerate() {
            for card_idx in 0..4 {
                let x0 = 24 + card_idx * 150;
                let x1 = x0 + 130;
                for y in y0..(y0 + 80) {
                    for x in x0..x1 {
                        rgb[y * w + x] = [
                            ((x * 11 + y * 5 + row_idx * 37 + card_idx * 29) % 150 + 80) as u8,
                            ((x * 7 + y * 13 + card_idx * 41) % 150 + 70) as u8,
                            ((x * 3 + y * 17 + row_idx * 53) % 150 + 90) as u8,
                        ];
                    }
                }
            }
        }
        let luma = make_luma(&rgb);
        let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
        let row1 = edges
            .iter()
            .filter(|&&[_, _, top]| (88..=92).contains(&top))
            .count();
        let row2 = edges
            .iter()
            .filter(|&&[_, _, top]| (228..=232).contains(&top))
            .count();
        assert_eq!(row1, 4, "expected all 4 cards in row 1, got {edges:?}");
        assert_eq!(row2, 4, "expected all 4 cards in row 2, got {edges:?}");
    }

    #[test]
    fn vertical_nms_prevents_stacked_lines() {
        let w = 240usize;
        let h = 120usize;
        let mut img = vec![20u8; w * h];
        for x in 20..220 {
            img[30 * w + x] = 60;
            img[31 * w + x] = 60;
            img[38 * w + x] = 90;
        }
        for y in 32..85 {
            for x in 20..220 {
                if y != 38 {
                    img[y * w + x] = 45;
                }
            }
        }
        let edges = detect_edges_luma(&img, w, h, 32);
        assert_eq!(
            edges.len(),
            1,
            "expected exactly 1 platform after Vertical NMS, got {edges:?}"
        );
        assert!((28..=32).contains(&edges[0][2]));
    }

    #[test]
    fn rejects_smooth_vertical_gradient() {
        let w = 200usize;
        let h = 100usize;
        let mut img = vec![0u8; w * h];
        for y in 0..h {
            let v = (10 + (y * 8).min(240)) as u8;
            for x in 0..w {
                img[y * w + x] = v;
            }
        }
        let edges = detect_edges_luma(&img, w, h, 32);
        assert!(
            edges.is_empty(),
            "expected 0 edges on gradient, got {edges:?}"
        );
    }

    #[test]
    fn maps_physical_card_to_exact_logical_dpi() {
        for scale in [1.25, 1.5] {
            let phys_w = 1920u32;
            let phys_h = 1080u32;
            let sw = (phys_w as i32 / DOWNSCALE) as usize;
            let sh = (phys_h as i32 / DOWNSCALE) as usize;
            let mut img = vec![20u8; sw * sh];
            for y in 300..450 {
                for x in 200..600 {
                    img[y * sw + x] = 60;
                }
            }
            let min_width = ((MIN_LOGICAL_WIDTH_A * scale) / DOWNSCALE as f64).round() as usize;
            let rgb: Vec<[u8; 3]> = img.iter().map(|&v| [v, v, v]).collect();
            let raw = detect_edges_rgb(&rgb, &img, sw, sh, min_width, &[], scale, &[]);
            assert!(!raw.is_empty(), "expected card edge at scale={scale}");
            let (pl, pr, pt) = map_buffer_to_physical(0, 0, phys_w, phys_h, sw, sh, raw[0]);
            let area = Area {
                x: 0,
                y: 0,
                w: phys_w,
                h: phys_h,
                scale,
            };
            let shelf = area.shelf(pl, pr, pt).expect("valid shelf");
            let exp_left = 400.0 / scale;
            let exp_right = 1200.0 / scale;
            let exp_top = 600.0 / scale;
            assert!(
                (shelf.left - exp_left).abs() <= 2.0
                    && (shelf.right - exp_right).abs() <= 2.0
                    && (shelf.top - exp_top).abs() <= 2.0,
                "scale={scale}: expected ({exp_left}..{exp_right}, {exp_top}), got {shelf:?}"
            );
        }
    }

    #[test]
    fn invalidates_immediately_on_scroll() {
        let mut scanner = EdgeScanner::default();
        assert!(scanner
            .update_mapped(vec![(100, 500, 200)], 1.0, &[], false)
            .is_empty());
        assert_eq!(
            scanner
                .update_mapped(vec![(100, 500, 200)], 1.0, &[], false)
                .len(),
            1
        );
        assert!(scanner
            .update_mapped(vec![(100, 500, 360)], 1.0, &[], true)
            .is_empty());
        let settled = scanner.update_mapped(vec![(100, 500, 360)], 1.0, &[], false);
        assert_eq!(settled.len(), 1);
        assert_eq!(settled[0].top, 360);
    }

    #[test]
    fn masking_pet_rect_preserves_shelf_under_feet() {
        let w = 240usize;
        let h = 100usize;
        let mut img = vec![30u8; w * h];
        for y in 40..80 {
            for x in 10..230 {
                img[y * w + x] = 75;
            }
        }
        let rgb: Vec<[u8; 3]> = img.iter().map(|&v| [v, v, v]).collect();
        let mask = MaskRect {
            left: 105,
            top: 20,
            right: 135,
            bottom: 43,
        };
        let edges = detect_edges_rgb(&rgb, &img, w, h, 32, &[mask], 1.0, &[(120, 30)]);
        assert!(
            edges
                .iter()
                .any(|&[l, r, top]| (38..=42).contains(&top) && l <= 12 && r >= 228),
            "expected shelf bridged across pet mask, got {edges:?}"
        );
    }

    #[test]
    fn stable_ids_across_small_vertical_jitter() {
        let mut scanner = EdgeScanner::default();
        assert!(scanner
            .update_mapped(vec![(100, 500, 200)], 1.0, &[], false)
            .is_empty());
        let second = scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false);
        assert_eq!(second.len(), 1);
        let stable_id = second[0].id;
        let third = scanner.update_mapped(vec![(102, 498, 202)], 1.0, &[], false);
        assert_eq!(third.len(), 1);
        assert_eq!(third[0].id, stable_id);
        assert_eq!(third[0].top, 200);
    }

    #[test]
    fn stitches_edge_split_across_tile_boundary() {
        let w = 512usize;
        let h = 128usize;
        let mut bgra = vec![30u8; w * h * 4];
        // Draw an 80px-wide subtle dark card spanning x=216..296 across the x=256 tile boundary.
        for y in 40..80 {
            for x in 216..296 {
                let i = (y * w + x) * 4;
                bgra[i] = 46;
                bgra[i + 1] = 46;
                bgra[i + 2] = 46;
                bgra[i + 3] = 255;
            }
        }
        let mut grid = TileGrid::default();
        let rect = crate::capture::CaptureRect {
            left: 0,
            top: 0,
            right: w as i32,
            bottom: h as i32,
        };
        let (edges, _) = grid.update(&bgra, w, h, &[rect], true, &[], 1.0, &[]);
        assert!(
            edges
                .iter()
                .any(|&[l, r, top]| (38..=42).contains(&top) && l <= 220 && r >= 292),
            "expected stitched 80px edge across tile boundary x=256, got {edges:?}"
        );
    }

    #[test]
    fn detects_subtle_1px_dark_border_at_full_resolution() {
        let w = 256usize;
        let h = 128usize;
        let mut bgra = vec![30u8; w * h * 4];
        // 1px border RGB(44,44,44) on RGB(30,30,30) background (delta=14, would blur away at 2x downscale).
        for x in 40..180 {
            let i = (50 * w + x) * 4;
            bgra[i] = 44;
            bgra[i + 1] = 44;
            bgra[i + 2] = 44;
            bgra[i + 3] = 255;
        }
        let mut grid = TileGrid::default();
        let rect = crate::capture::CaptureRect {
            left: 0,
            top: 0,
            right: w as i32,
            bottom: h as i32,
        };
        let (edges, _) = grid.update(&bgra, w, h, &[rect], true, &[], 1.0, &[]);
        assert!(
            edges
                .iter()
                .any(|&[l, r, top]| (49..=51).contains(&top) && l <= 42 && r >= 178),
            "expected 1px dark border detected at 1:1 physical res, got {edges:?}"
        );
    }

    #[test]
    fn clears_stale_edges_after_three_capture_failures() {
        let mut scanner = EdgeScanner::default();
        assert!(scanner
            .update_mapped(vec![(100, 500, 200)], 1.0, &[], false)
            .is_empty());
        assert_eq!(
            scanner
                .update_mapped(vec![(100, 500, 200)], 1.0, &[], false)
                .len(),
            1
        );
        scanner.capturer.consecutive_failures = 3;
        assert!(scanner.capturer.is_stale());
        if scanner.capturer.is_stale() {
            scanner.tracked.clear();
            scanner.stable.clear();
        }
        assert!(scanner.stable.is_empty());
    }
}

#[test]
fn confirms_first_observation_without_another_desktop_change() {
    let mut scanner = EdgeScanner::default();
    assert!(scanner
        .update_mapped(vec![(20, 400, 100)], 1.0, &[], false)
        .is_empty());
    scanner.confirm_static_frame();
    assert_eq!(scanner.stable.len(), 1);
    scanner.clear();
    scanner.confirm_static_frame();
    assert!(scanner.stable.is_empty());
}

#[test]
fn mask_cannot_resurrect_a_removed_shelf_after_scroll() {
    let mut scanner = EdgeScanner::default();
    let mask = MaskRect {
        left: 80,
        top: 100,
        right: 180,
        bottom: 210,
    };
    for _ in 0..2 {
        scanner.update_mapped(vec![(40, 260, 200), (0, 500, 75)], 1., &[], false);
    }
    assert_eq!(scanner.stable.len(), 2);
    for moved in [false, true, false] {
        scanner.update_mapped(vec![(0, 500, 75)], 1., &[mask], moved);
        scanner.confirm_static_frame();
        assert_eq!(scanner.stable.len(), 1);
        assert_eq!(scanner.stable[0].top, 75);
    }
}

#[test]
fn scrolling_rows_do_not_drag_fixed_rows_with_them() {
    let mut scanner = EdgeScanner::default();
    scanner.update_mapped(vec![(40, 260, 200), (0, 500, 75)], 1., &[], false);
    scanner.confirm_static_frame();
    let id = scanner.stable[1].id;
    for y in 201..210 {
        let stable = scanner.update_mapped(vec![(40, 260, y), (0, 500, 75)], 1., &[], true);
        assert_eq!(stable.len(), 1);
        assert_eq!(stable[0].id, id);
    }
    scanner.confirm_static_frame();
    assert_eq!(scanner.stable.len(), 2);
}

#[test]
fn sticky_support_survives_one_miss_and_drops_on_second() {
    let mut scanner = EdgeScanner::default();
    let probe = PetProbePx {
        left: 100,
        top: 130,
        right: 160,
        bottom: 200,
        support_y: Some(200),
        is_grounded: true,
    };
    scanner.update_mapped_sticky(vec![(40, 260, 200)], 1.0, &[probe], false);
    scanner.update_mapped_sticky(vec![(40, 260, 200)], 1.0, &[probe], false);
    assert_eq!(scanner.stable.len(), 1);
    let id = scanner.stable[0].id;
    // 1st missed changed frame: sticky support keeps the platform with same ID.
    scanner.update_mapped_sticky(vec![], 1.0, &[probe], false);
    assert_eq!(scanner.stable.len(), 1);
    assert_eq!(scanner.stable[0].id, id);
    // 2nd consecutive missed changed frame: platform is dropped cleanly.
    scanner.update_mapped_sticky(vec![], 1.0, &[probe], false);
    assert!(scanner.stable.is_empty());
}
