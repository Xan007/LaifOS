use super::scan::{scan_region, Img};
use super::{
    color_dist, DownsampleBuf, PetProbePx, RawSpan, RawWall, MAX_GLOBAL_EDGES, MAX_GLOBAL_WALLS,
};
use crate::visual_edges::MaskRect;

fn overlap_ratio(al: i32, ar: i32, bl: i32, br: i32) -> f64 {
    let inter = (ar.min(br) - al.max(bl)).max(0) as f64;
    let min_len = ((ar - al).min(br - bl)).max(1) as f64;
    inter / min_len
}

fn merge_and_nms(mut spans: Vec<RawSpan>, scale: f64, max_edges: usize) -> Vec<RawSpan> {
    if spans.is_empty() {
        return spans;
    }
    spans.sort_by_key(|s| (s.top, std::cmp::Reverse(s.right - s.left)));
    let row_tol = (3.0 * scale).round().max(2.0) as i32;
    let mut merged: Vec<RawSpan> = Vec::with_capacity(spans.len());
    for s in spans {
        if let Some(prev) = merged
            .iter_mut()
            .find(|p| (p.top - s.top).abs() <= row_tol && overlap_ratio(p.left, p.right, s.left, s.right) >= 0.4)
        {
            prev.left = prev.left.min(s.left);
            prev.right = prev.right.max(s.right);
            prev.strength = prev.strength.max(s.strength);
            prev.from_roi |= s.from_roi;
        } else {
            merged.push(s);
        }
    }
    let nms_gap = (5.0 * scale).round().max(4.0) as i32;
    merged.sort_by_key(|s| {
        let len = (s.right - s.left) as i64;
        (
            std::cmp::Reverse(s.from_roi as u8),
            std::cmp::Reverse(len * (s.strength as i64).max(1)),
            s.top,
        )
    });
    let mut kept: Vec<RawSpan> = Vec::with_capacity(merged.len().min(max_edges));
    for cand in merged {
        if let Some(k) = kept.iter_mut().find(|k| {
            (k.top - cand.top).abs() < nms_gap
                && overlap_ratio(k.left, k.right, cand.left, cand.right) >= 0.35
        }) {
            if (k.top - cand.top).abs() <= 2 {
                k.left = k.left.min(cand.left);
                k.right = k.right.max(cand.right);
                k.strength = k.strength.max(cand.strength);
                k.from_roi |= cand.from_roi;
            }
            continue;
        }
        kept.push(cand);
        if kept.len() >= max_edges {
            break;
        }
    }
    kept.sort_by_key(|s| (s.top, s.left));
    kept
}

fn bridge_across_masks(spans: Vec<RawSpan>, masks: &[MaskRect], scale: f64) -> Vec<RawSpan> {
    if masks.is_empty() || spans.len() < 2 {
        return spans;
    }
    let max_mask_w = masks.iter().map(|m| (m.right - m.left).max(0)).max().unwrap_or(0);
    let max_gap = max_mask_w + (24.0 * scale).round() as i32;
    let mut sorted = spans;
    sorted.sort_by_key(|s| (s.top, s.left));
    let mut out: Vec<RawSpan> = Vec::with_capacity(sorted.len());
    for s in sorted {
        if let Some(prev) = out.last_mut() {
            let same_row = (prev.top - s.top).abs() <= (3.0 * scale).round().max(2.0) as i32;
            let gap = s.left - prev.right;
            let bridged = gap >= -4
                && gap <= max_gap
                && masks.iter().any(|m| {
                    m.left <= prev.right + 6
                        && m.right >= s.left - 6
                        && m.top <= s.top + 6
                        && m.bottom >= prev.top - 6
                });
            if same_row && bridged {
                prev.right = prev.right.max(s.right);
                prev.strength = prev.strength.max(s.strength);
                prev.from_roi |= s.from_roi;
                continue;
            }
        }
        out.push(s);
    }
    out
}

pub fn scan_pet_roi(
    bgra: &[u8],
    w: usize,
    h: usize,
    probes: &[PetProbePx],
    scale: f64,
    excluded_from_capture: bool,
    out: &mut Vec<RawSpan>,
) {
    out.clear();
    if probes.is_empty() || w < 16 || h < 16 || bgra.len() < w * h * 4 {
        return;
    }
    let img = Img { data: bgra, rgb: None, w, h };
    let s = scale.max(1.0);
    let min_side_anchor = (20.0 * s).round() as i32;
    let body_pad = (4.0 * s).round() as i32;
    let image_offsets = [
        (6.0 * s).round().max(4.0) as usize,
        (14.0 * s).round().max(10.0) as usize,
        (22.0 * s).round().max(16.0) as usize,
    ];
    let mut local_spans: Vec<RawSpan> = Vec::with_capacity(24);
    for p in probes {
        let feet_y = p.bottom;
        let single_mask = [MaskRect {
            left: p.left - body_pad,
            top: p.top - body_pad,
            right: p.right + body_pad,
            bottom: p.bottom + body_pad,
        }];
        let active_mask: &[MaskRect] = if excluded_from_capture { &[] } else { &single_mask };
        let x0 = (p.left - (160.0 * s).round() as i32).max(1) as usize;
        let x1 = (p.right + (160.0 * s).round() as i32).min(w as i32 - 1) as usize;
        let y0 = (p.top - (150.0 * s).round() as i32).max(3) as usize;
        let y1 = (feet_y + (120.0 * s).round() as i32).min(h as i32 - 4) as usize;
        let min_w = (20.0 * s).round().max(16.0) as usize;

        local_spans.clear();
        scan_region(&img, x0, x1, y0, y1, 1, min_w, 2, active_mask, image_offsets, true, &mut local_spans);
        if excluded_from_capture {
            out.extend_from_slice(&local_spans);
            continue;
        }

        let sup_y0 = feet_y - (10.0 * s).round() as i32;
        let sup_y1 = feet_y + (24.0 * s).round() as i32;
        let m_left = single_mask[0].left;
        let m_right = single_mask[0].right;
        let mut bridged: Vec<RawSpan> = Vec::with_capacity(local_spans.len());
        let mut used = vec![false; local_spans.len()];
        for i in 0..local_spans.len() {
            if used[i] {
                continue;
            }
            let a = local_spans[i];
            if a.top >= sup_y0 && a.top <= sup_y1 {
                let (mut left, mut right, mut strength) = (a.left, a.right, a.strength);
                for j in (i + 1)..local_spans.len() {
                    if used[j] {
                        continue;
                    }
                    let b = local_spans[j];
                    if (b.top - a.top).abs() <= 2
                        && (a.right <= m_left + 4 && b.left >= m_right - 4
                            || b.right <= m_left + 4 && a.left >= m_right - 4)
                    {
                        left = left.min(b.left);
                        right = right.max(b.right);
                        strength = strength.max(b.strength);
                        used[j] = true;
                    }
                }
                let touches_mask = (a.right >= m_left - 4 && a.right <= m_left + 4)
                    || (a.left >= m_right - 4 && a.left <= m_right + 4);
                if touches_mask && (a.right - a.left) >= min_side_anchor && right - left == a.right - a.left {
                    left = left.min(m_left);
                    right = right.max(m_right);
                }
                bridged.push(RawSpan { left, right, top: a.top, strength, from_roi: true });
            } else {
                bridged.push(a);
            }
        }
        out.extend(bridged);
    }
    *out = merge_and_nms(std::mem::take(out), scale, 24);
}

pub fn scan_global_fast(ds: &DownsampleBuf, masks: &[MaskRect], scale: f64, out: &mut Vec<RawSpan>) {
    out.clear();
    if ds.w < 16 || ds.h < 16 || ds.rgb.len() < ds.w * ds.h {
        return;
    }
    let img = Img { data: &[], rgb: Some(&ds.rgb), w: ds.w, h: ds.h };
    let s = scale.max(1.0);
    let min_w = ((56.0 * s) / 2.0).round().max(16.0) as usize;
    let image_offsets = [
        ((6.0 * s) / 2.0).round().max(3.0) as usize,
        ((14.0 * s) / 2.0).round().max(6.0) as usize,
        ((22.0 * s) / 2.0).round().max(10.0) as usize,
    ];
    scan_region(&img, 1, ds.w - 1, 3, ds.h - 4, 2, min_w, 2, masks, image_offsets, false, out);
    let bridged = bridge_across_masks(std::mem::take(out), masks, scale);
    *out = merge_and_nms(bridged, scale, MAX_GLOBAL_EDGES);
}

pub fn scan_walls_fast(ds: &DownsampleBuf, scale: f64, out: &mut Vec<RawWall>) {
    out.clear();
    if ds.w < 16 || ds.h < 32 || ds.rgb.len() < ds.w * ds.h {
        return;
    }
    let min_h = ((80.0 * scale.max(1.0)) / 2.0).round().max(24.0) as usize;
    let mut x = 2usize;
    while x + 2 < ds.w {
        let (mut top, mut run, mut sum) = (0usize, 0usize, 0u32);
        for y in 2..(ds.h - 2) {
            let l = ds.rgb[y * ds.w + x - 1];
            let c = ds.rgb[y * ds.w + x];
            let d = color_dist(c, l);
            let left_flat = color_dist(l, ds.rgb[y * ds.w + x - 2]) <= 5;
            if d >= 8 && left_flat {
                if run == 0 {
                    top = y;
                }
                run += 1;
                sum += d;
            } else {
                if run >= min_h {
                    out.push(RawWall { x: (x * 2) as i32, top: (top * 2) as i32, bottom: (y * 2) as i32, strength: sum / run as u32 });
                }
                run = 0;
                sum = 0;
            }
        }
        if run >= min_h {
            out.push(RawWall { x: (x * 2) as i32, top: (top * 2) as i32, bottom: ((ds.h - 2) * 2) as i32, strength: sum / run as u32 });
        }
        x += 2;
    }
    out.sort_by_key(|w| std::cmp::Reverse((w.bottom - w.top) as i64 * (w.strength as i64).max(1)));
    let mut kept: Vec<RawWall> = Vec::with_capacity(MAX_GLOBAL_WALLS);
    for cand in out.drain(..) {
        let dup = kept
            .iter()
            .any(|k| (k.x - cand.x).abs() <= 6 && overlap_ratio(k.top, k.bottom, cand.top, cand.bottom) >= 0.35);
        if !dup {
            kept.push(cand);
            if kept.len() >= MAX_GLOBAL_WALLS {
                break;
            }
        }
    }
    *out = kept;
}

pub fn combine_tiers(roi: &[RawSpan], global: &[RawSpan], scale: f64) -> Vec<(i32, i32, i32)> {
    let mut all = Vec::with_capacity(roi.len() + global.len());
    all.extend_from_slice(roi);
    all.extend_from_slice(global);
    merge_and_nms(all, scale, MAX_GLOBAL_EDGES + 12)
        .into_iter()
        .map(|s| (s.left, s.right, s.top))
        .collect()
}
