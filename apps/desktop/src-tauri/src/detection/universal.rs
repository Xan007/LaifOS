use crate::visual_edges::MaskRect;

pub const MAX_GLOBAL_EDGES: usize = 44;
pub const MAX_GLOBAL_WALLS: usize = 16;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PetProbePx {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub support_y: Option<i32>,
    pub is_grounded: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RawSpan {
    pub left: i32,
    pub right: i32,
    pub top: i32,
    pub strength: u32,
    pub from_roi: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RawWall {
    pub x: i32,
    pub top: i32,
    pub bottom: i32,
    pub strength: u32,
}

#[derive(Default)]
pub struct DownsampleBuf {
    pub rgb: Vec<[u8; 3]>,
    pub w: usize,
    pub h: usize,
}

impl DownsampleBuf {
    pub fn clear(&mut self) {
        self.rgb.fill([0, 0, 0]);
        self.rgb.clear();
        self.w = 0;
        self.h = 0;
    }

/// Single-pass 2x2 integer box downsample from BGRA into reused RGB buffer.
    pub fn fill_from_bgra(&mut self, bgra: &[u8], w: usize, h: usize) -> bool {
        let dw = w / 2;
        let dh = h / 2;
        if dw < 8 || dh < 8 || bgra.len() < w * h * 4 {
            return false;
        }
        let needed = dw * dh;
        if self.rgb.len() != needed {
            self.rgb.resize(needed, [0, 0, 0]);
        }
        self.w = dw;
        self.h = dh;
        let stride = w * 4;
        for dy in 0..dh {
            let r0 = dy * 2 * stride;
            let row0 = &bgra[r0..r0 + dw * 8];
            let dst = &mut self.rgb[dy * dw..(dy + 1) * dw];
            for dx in 0..dw {
                // Fast top-left-plus-right-neighbor 2px average on row 0 (half memory traffic).
                let p0 = dx * 8;
                let p1 = p0 + 4;
                dst[dx] = [
                    ((row0[p0 + 2] as u16 + row0[p1 + 2] as u16) >> 1) as u8,
                    ((row0[p0 + 1] as u16 + row0[p1 + 1] as u16) >> 1) as u8,
                    ((row0[p0] as u16 + row0[p1] as u16) >> 1) as u8,
                ];
            }
        }
        true
    }
}

/// Fast polarity-agnostic perceptual integer color distance (captures luma + chroma).
#[inline(always)]
pub fn color_dist(a: [u8; 3], b: [u8; 3]) -> u32 {
    let ya = (a[0] as u32 * 77 + a[1] as u32 * 150 + a[2] as u32 * 29) >> 8;
    let yb = (b[0] as u32 * 77 + b[1] as u32 * 150 + b[2] as u32 * 29) >> 8;
    let dy = ya.abs_diff(yb);
    let dr = a[0].abs_diff(b[0]) as u32;
    let dg = a[1].abs_diff(b[1]) as u32;
    let db = a[2].abs_diff(b[2]) as u32;
    let chroma = (dr * 2 + dg * 4 + db * 3) / 9;
    dy.max(chroma)
}

#[inline(always)]
fn adaptive_min_jump(above_noise: u32) -> Option<u32> {
    if above_noise <= 2 {
        Some(7)
    } else if above_noise <= 6 {
        Some(7 + above_noise * 3)
    } else {
        None
    }
}

#[inline(always)]
fn bgra_rgb(bgra: &[u8], w: usize, x: usize, y: usize) -> [u8; 3] {
    let i = (y * w + x) * 4;
    [bgra[i + 2], bgra[i + 1], bgra[i]]
}

#[inline(always)]
fn masked(masks: &[MaskRect], x: i32, y: i32) -> bool {
    masks
        .iter()
        .any(|m| x >= m.left && x < m.right && y >= m.top && y < m.bottom)
}

/// Generic horizontal span scanner over either RGB (2x downsampled) or BGRA (1:1 ROI).
struct Img<'a> {
    data: &'a [u8],
    rgb: Option<&'a [[u8; 3]]>,
    w: usize,
    h: usize,
}

impl<'a> Img<'a> {
    #[inline(always)]
    fn px(&self, x: usize, y: usize) -> [u8; 3] {
        if let Some(rgb) = self.rgb {
            rgb[y * self.w + x]
        } else {
            bgra_rgb(self.data, self.w, x, y)
        }
    }
}

fn row_noise(img: &Img<'_>, x0: usize, x1: usize, y: usize, step: usize) -> u32 {
    if x1 <= x0 + step {
        return 0;
    }
    let mut sum = 0u32;
    let mut cnt = 0u32;
    let mut prev = img.px(x0, y);
    let mut x = x0 + step;
    while x < x1 {
        let cur = img.px(x, y);
        sum += color_dist(cur, prev);
        prev = cur;
        cnt += 1;
        x += step;
    }
    sum.checked_div(cnt).unwrap_or(0)
}

fn verify_image_body(
    img: &Img<'_>,
    left: usize,
    right: usize,
    y: usize,
    offsets: [usize; 3],
) -> bool {
    if y < 2 || y + offsets[2] >= img.h || right <= left + 4 {
        return false;
    }
    let total = right - left;
    let step = (total / 24).max(1);
    let mut cont = 0usize;
    let mut checked = 0usize;
    let mut x = left;
    while x < right {
        let bg = img.px(x, y - 2);
        let d0 = color_dist(img.px(x, y), bg);
        let d1 = color_dist(img.px(x, y + 1), bg);
        checked += 1;
        if d0.max(d1) >= 12 {
            cont += 1;
        }
        x += step;
    }
    if checked == 0 || cont * 100 < checked * 85 {
        return false;
    }
    let mut body_diff = 0usize;
    let mut body_total = 0usize;
    for dy in offsets {
        let ry = y + dy;
        if ry >= img.h {
            continue;
        }
        let mut bx = left;
        while bx < right {
            body_total += 1;
            if color_dist(img.px(bx, ry), img.px(bx, y - 2)) >= 10 {
                body_diff += 1;
            }
            bx += step;
        }
    }
    body_total > 0 && body_diff * 100 >= body_total * 72
}

#[allow(clippy::too_many_arguments)]
fn scan_region(
    img: &Img<'_>,
    x0: usize,
    x1: usize,
    y0: usize,
    y1: usize,
    coord_scale: i32,
    min_width_px: usize,
    max_gap: usize,
    masks: &[MaskRect],
    image_offsets: [usize; 3],
    from_roi: bool,
    out: &mut Vec<RawSpan>,
) {
    let rs = y0.max(3);
    let re = y1.min(img.h.saturating_sub(4));
    let cs = x0.max(1);
    let ce = x1.min(img.w.saturating_sub(1));
    if re <= rs || ce <= cs + min_width_px {
        return;
    }
    let sample_step = if coord_scale == 1 { 2 } else { 1 };
    let mut y = rs;
    while y < re {
        // Fast skip for uniform horizontal bands (huge speedup on flat dark/light UIs).
        if let Some(rgb) = img.rgb {
            let rm2 = &rgb[(y - 2) * img.w + cs..(y - 2) * img.w + ce];
            let ry = &rgb[y * img.w + cs..y * img.w + ce];
            let rp2 = &rgb[(y + 2) * img.w + cs..(y + 2) * img.w + ce];
            if rm2 == ry && ry == rp2 {
                y += 1;
                continue;
            }
        }
        let mid_a = img.px(cs + (ce - cs) / 2, y - 2);
        let mid_b = img.px(cs + (ce - cs) / 2, y + 2);
        if color_dist(mid_a, mid_b) <= 2 {
            let q1_diff = color_dist(
                img.px(cs + (ce - cs) / 4, y - 2),
                img.px(cs + (ce - cs) / 4, y),
            );
            let q3_diff = color_dist(
                img.px(cs + ((ce - cs) * 3) / 4, y - 2),
                img.px(cs + ((ce - cs) * 3) / 4, y),
            );
            if q1_diff <= 2 && q3_diff <= 2 && row_noise(img, cs, ce, y, 24) <= 1 {
                y += 1;
                continue;
            }
        }

        let mut start: Option<usize> = None;
        let mut last = 0usize;
        let mut gap = 0usize;
        let mut sum = 0u32;
        let mut cnt = 0u32;
        let mut has_card = false;

        let mut x = cs;
        while x < ce {
            let px_x = (x as i32) * coord_scale;
            let px_y = (y as i32) * coord_scale;
            if !masks.is_empty() && masked(masks, px_x, px_y) {
                if let Some(s) = start.take() {
                    emit_if_valid(
                        img,
                        s,
                        last + 1,
                        y,
                        sum,
                        cnt,
                        has_card,
                        min_width_px,
                        coord_scale,
                        image_offsets,
                        from_roi,
                        out,
                    );
                }
                gap = 0;
                sum = 0;
                cnt = 0;
                has_card = false;
                x += 1;
                continue;
            }

            let m2 = img.px(x, y - 2);
            let m1 = img.px(x, y - 1);
            let cy = img.px(x, y);
            let p1 = img.px(x, y + 1);
            let p2 = img.px(x, y + 2);
            let m2l = img.px(x - 1, y - 2);

            let top_flat = color_dist(m2, m2l) <= 5 && color_dist(m1, m2) <= 5;
            let mut strength = 0u32;
            let mut is_card_px = false;
            if top_flat {
                let d_plane = color_dist(p2, m2);
                let d_cy_m = color_dist(cy, m2);
                let d_p1_m = color_dist(p1, m2);
                let d_edge = d_cy_m.max(d_p1_m);
                let bot_flat = color_dist(p2, img.px(x - 1, y + 2)) <= 6;

                // Profile 1: Solid plane change (dark, light, or isoluminant color).
                if bot_flat && d_plane >= 7 && d_edge >= 4 {
                    strength = d_plane.max(d_edge);
                // Profile 2: Thin 1-2px outline border (same fill above & below).
                } else if bot_flat && d_cy_m >= 8 && color_dist(cy, p2) >= 8 {
                    strength = d_cy_m;
                } else if bot_flat && d_p1_m >= 8 && color_dist(p1, p2) >= 8 {
                    strength = d_p1_m;
                // Profile 3: Image / thumbnail / banner card top edge.
                } else if d_edge >= 12 {
                    strength = d_edge;
                    is_card_px = true;
                }
            }

            if strength > 0 {
                if start.is_none() {
                    start = Some(x);
                    sum = 0;
                    cnt = 0;
                    has_card = false;
                }
                last = x;
                gap = 0;
                sum += strength;
                cnt += 1;
                if is_card_px {
                    has_card = true;
                }
            } else if start.is_some() {
                gap += 1;
                if gap > max_gap {
                    if let Some(s) = start.take() {
                        emit_if_valid(
                            img,
                            s,
                            last + 1,
                            y,
                            sum,
                            cnt,
                            has_card,
                            min_width_px,
                            coord_scale,
                            image_offsets,
                            from_roi,
                            out,
                        );
                    }
                    gap = 0;
                    sum = 0;
                    cnt = 0;
                    has_card = false;
                }
            }
            let _ = sample_step;
            x += 1;
        }
        if let Some(s) = start {
            emit_if_valid(
                img,
                s,
                last + 1,
                y,
                sum,
                cnt,
                has_card,
                min_width_px,
                coord_scale,
                image_offsets,
                from_roi,
                out,
            );
        }
        y += 1;
    }
}

#[allow(clippy::too_many_arguments)]
fn emit_if_valid(
    img: &Img<'_>,
    left: usize,
    right: usize,
    y: usize,
    sum: u32,
    cnt: u32,
    has_card_hint: bool,
    min_width_px: usize,
    coord_scale: i32,
    image_offsets: [usize; 3],
    from_roi: bool,
    out: &mut Vec<RawSpan>,
) {
    let width = right.saturating_sub(left);
    if width < min_width_px || cnt == 0 {
        return;
    }
    let step = (width / 24).max(1);
    let above_noise = row_noise(img, left, right, y - 2, step);
    let Some(min_jump) = adaptive_min_jump(above_noise) else {
        return;
    };
    let avg = sum / cnt;
    if avg < min_jump {
        return;
    }
    // Check bottom noise for flat profiles, or body fill for textured image cards.
    let below_noise = row_noise(img, left, right, y + 2, step);
    let edge_noise = row_noise(img, left, right, y, step);
    if below_noise <= 3 && edge_noise <= 10 {
        // Profile 1 (plane change) or Profile 2 (1-2px outline border) verified!
    } else if has_card_hint && verify_image_body(img, left, right, y, image_offsets) {
        // Profile 3 (image/thumbnail card) verified!
    } else {
        return;
    }
    out.push(RawSpan {
        left: (left as i32) * coord_scale,
        right: (right as i32) * coord_scale,
        top: (y as i32) * coord_scale,
        strength: avg,
        from_roi,
    });
}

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
    // Vertical NMS: keep distinct close shelves, collapse duplicate lines within 5 logical px.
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
            // Union overlapping spans on the same row so a shorter ROI fragment
            // never truncates or punches a hole in a wider global box edge.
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

/// Bridge collinear horizontal spans that were split by an opaque mask rect.
fn bridge_across_masks(spans: Vec<RawSpan>, masks: &[MaskRect], scale: f64) -> Vec<RawSpan> {
    if masks.is_empty() || spans.len() < 2 {
        return spans;
    }
    let max_mask_w = masks
        .iter()
        .map(|m| (m.right - m.left).max(0))
        .max()
        .unwrap_or(0);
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

/// Tier 1: Local Foot-Lock ROI radar at native 1:1 resolution around each pet.
/// When `excluded_from_capture` is true (Windows WDA_EXCLUDEFROMCAPTURE active),
/// scans the pure unobstructed desktop behind the pet with no mask at all.
/// Otherwise excludes [pet_left - 4 .. pet_right + 4] and bridges under the feet.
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
    let img = Img {
        data: bgra,
        rgb: None,
        w,
        h,
    };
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
        let active_mask: &[MaskRect] = if excluded_from_capture {
            &[]
        } else {
            &single_mask
        };
        let x0 = (p.left - (160.0 * s).round() as i32).max(1) as usize;
        let x1 = (p.right + (160.0 * s).round() as i32).min(w as i32 - 1) as usize;
        let y0 = (p.top - (150.0 * s).round() as i32).max(3) as usize;
        let y1 = (feet_y + (120.0 * s).round() as i32).min(h as i32 - 4) as usize;
        let min_w = (20.0 * s).round().max(16.0) as usize;

        local_spans.clear();
        scan_region(
            &img,
            x0,
            x1,
            y0,
            y1,
            1,
            min_w,
            2,
            active_mask,
            image_offsets,
            true,
            &mut local_spans,
        );

        if excluded_from_capture {
            out.extend_from_slice(&local_spans);
            continue;
        }

        // Fallback when WDA_EXCLUDEFROMCAPTURE is unavailable: bridge self-occluded
        // horizontal spans directly under the pet's feet.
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
                let mut left = a.left;
                let mut right = a.right;
                let mut strength = a.strength;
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
                bridged.push(RawSpan {
                    left,
                    right,
                    top: a.top,
                    strength,
                    from_roi: true,
                });
            } else {
                bridged.push(a);
            }
        }
        out.extend(bridged);
    }
    let merged = merge_and_nms(std::mem::take(out), scale, 24);
    *out = merged;
}

/// Tier 2: Fast global scan on 2x2 downsampled RGB buffer (<= 6 ms for 1920x1080 in release).
pub fn scan_global_fast(
    ds: &DownsampleBuf,
    masks: &[MaskRect],
    scale: f64,
    out: &mut Vec<RawSpan>,
) {
    out.clear();
    if ds.w < 16 || ds.h < 16 || ds.rgb.len() < ds.w * ds.h {
        return;
    }
    let img = Img {
        data: &[],
        rgb: Some(&ds.rgb),
        w: ds.w,
        h: ds.h,
    };
    let s = scale.max(1.0);
    let min_w = ((56.0 * s) / 2.0).round().max(16.0) as usize;
    let image_offsets = [
        ((6.0 * s) / 2.0).round().max(3.0) as usize,
        ((14.0 * s) / 2.0).round().max(6.0) as usize,
        ((22.0 * s) / 2.0).round().max(10.0) as usize,
    ];
    scan_region(
        &img,
        1,
        ds.w - 1,
        3,
        ds.h - 4,
        2,
        min_w,
        2,
        masks,
        image_offsets,
        false,
        out,
    );
    let bridged = bridge_across_masks(std::mem::take(out), masks, scale);
    let merged = merge_and_nms(bridged, scale, MAX_GLOBAL_EDGES);
    *out = merged;
}

/// Fast vertical wall scan on the 2x2 downsampled buffer.
pub fn scan_walls_fast(ds: &DownsampleBuf, scale: f64, out: &mut Vec<RawWall>) {
    out.clear();
    if ds.w < 16 || ds.h < 32 || ds.rgb.len() < ds.w * ds.h {
        return;
    }
    let min_h = ((80.0 * scale.max(1.0)) / 2.0).round().max(24.0) as usize;
    let mut x = 2usize;
    while x + 2 < ds.w {
        let mut top = 0usize;
        let mut run = 0usize;
        let mut sum = 0u32;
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
                    out.push(RawWall {
                        x: (x * 2) as i32,
                        top: (top * 2) as i32,
                        bottom: (y * 2) as i32,
                        strength: sum / run as u32,
                    });
                }
                run = 0;
                sum = 0;
            }
        }
        if run >= min_h {
            out.push(RawWall {
                x: (x * 2) as i32,
                top: (top * 2) as i32,
                bottom: ((ds.h - 2) * 2) as i32,
                strength: sum / run as u32,
            });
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

/// Merge Tier 1 (ROI, highest priority) and Tier 2 (global) without losing ROI edges.
pub fn combine_tiers(roi: &[RawSpan], global: &[RawSpan], scale: f64) -> Vec<(i32, i32, i32)> {
    let mut all = Vec::with_capacity(roi.len() + global.len());
    all.extend_from_slice(roi);
    all.extend_from_slice(global);
    let merged = merge_and_nms(all, scale, MAX_GLOBAL_EDGES + 12);
    merged.into_iter().map(|s| (s.left, s.right, s.top)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn fill_bgra(w: usize, h: usize, rgb: [u8; 3]) -> Vec<u8> {
        let mut buf = vec![0u8; w * h * 4];
        for p in buf.chunks_exact_mut(4) {
            p[0] = rgb[2];
            p[1] = rgb[1];
            p[2] = rgb[0];
            p[3] = 255;
        }
        buf
    }

    fn set_px(buf: &mut [u8], w: usize, x: usize, y: usize, rgb: [u8; 3]) {
        let i = (y * w + x) * 4;
        buf[i] = rgb[2];
        buf[i + 1] = rgb[1];
        buf[i + 2] = rgb[0];
        buf[i + 3] = 255;
    }

    #[test]
    fn detects_dark_mode_gemini_card_low_contrast() {
        let (w, h) = (640, 320);
        let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
        for y in 120..220 {
            for x in 100..520 {
                set_px(&mut buf, w, x, y, [0x1e, 0x1f, 0x20]);
            }
        }
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut out = Vec::new();
        scan_global_fast(&ds, &[], 1.0, &mut out);
        assert!(
            out.iter()
                .any(|s| (s.top - 120).abs() <= 2 && s.left <= 104 && s.right >= 516),
            "expected Gemini dark card at y=120, got {out:?}"
        );
    }

    #[test]
    fn detects_light_mode_card_low_contrast() {
        let (w, h) = (640, 320);
        let mut buf = fill_bgra(w, h, [0xf1, 0xf3, 0xf4]);
        for y in 100..220 {
            for x in 80..540 {
                set_px(&mut buf, w, x, y, [0xff, 0xff, 0xff]);
            }
        }
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut out = Vec::new();
        scan_global_fast(&ds, &[], 1.0, &mut out);
        assert!(
            out.iter()
                .any(|s| (s.top - 100).abs() <= 2 && s.left <= 84 && s.right >= 536),
            "expected light mode card at y=100, got {out:?}"
        );
    }

    #[test]
    fn detects_isoluminant_blue_card_on_gray_bg() {
        // Gray luma ~128 vs blue-ish tint with matching luma (~128) but high chroma distance.
        let (w, h) = (640, 320);
        let mut buf = fill_bgra(w, h, [128, 128, 128]);
        let card = [100, 126, 224];
        for y in 100..200 {
            for x in 120..480 {
                set_px(&mut buf, w, x, y, card);
            }
        }
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut out = Vec::new();
        scan_global_fast(&ds, &[], 1.0, &mut out);
        assert!(
            out.iter()
                .any(|s| (s.top - 100).abs() <= 2 && s.left <= 124 && s.right >= 476),
            "expected isoluminant card at y=100, got {out:?}"
        );
    }

    #[test]
    fn detects_1px_outline_input_in_roi_and_global() {
        let (w, h) = (640, 320);
        let bg = [0x13, 0x13, 0x14];
        let border = [0x38, 0x3b, 0x40];
        let mut buf = fill_bgra(w, h, bg);
        for x in 120..500 {
            set_px(&mut buf, w, x, 140, border);
            set_px(&mut buf, w, x, 141, border);
            set_px(&mut buf, w, x, 190, border);
        }
        for y in 140..191 {
            set_px(&mut buf, w, 120, y, border);
            set_px(&mut buf, w, 499, y, border);
        }
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut global = Vec::new();
        scan_global_fast(&ds, &[], 1.0, &mut global);
        assert!(
            global
                .iter()
                .any(|s| (s.top - 140).abs() <= 2 && s.left <= 124 && s.right >= 496),
            "global failed to detect 1px outline: {global:?}"
        );

        let probe = PetProbePx {
            left: 280,
            top: 80,
            right: 330,
            bottom: 140,
            support_y: Some(140),
            is_grounded: true,
        };
        let mut roi = Vec::new();
        scan_pet_roi(&buf, w, h, &[probe], 1.0, false, &mut roi);
        assert!(
            roi.iter()
                .any(|s| (s.top - 140).abs() <= 2 && s.left <= 260 && s.right >= 350),
            "ROI 1:1 failed to bridge 1px outline under pet: {roi:?}"
        );
    }

    #[test]
    fn detects_four_side_by_side_image_cards_and_rejects_text() {
        let (w, h) = (1200, 400);
        let mut buf = fill_bgra(w, h, [0x19, 0x1b, 0x1d]);
        for card_idx in 0..4 {
            let x0 = 40 + card_idx * 260;
            let x1 = x0 + 230;
            for y in 80..220 {
                for x in x0..x1 {
                    let r = ((x * 13 + y * 7 + card_idx * 47) % 160 + 70) as u8;
                    let g = ((x * 5 + y * 11 + card_idx * 31) % 160 + 60) as u8;
                    let b = ((x * 17 + y * 3 + card_idx * 61) % 160 + 75) as u8;
                    set_px(&mut buf, w, x, y, [r, g, b]);
                }
            }
        }
        // Simulated paragraph of alternating bright glyph strokes and dark gaps.
        for x in (80..900).step_by(6) {
            for dx in 0..2 {
                set_px(&mut buf, w, x + dx, 310, [215, 215, 215]);
                set_px(&mut buf, w, x + dx, 311, [215, 215, 215]);
            }
        }
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut out = Vec::new();
        scan_global_fast(&ds, &[], 1.0, &mut out);
        let cards: Vec<_> = out.iter().filter(|s| (s.top - 80).abs() <= 4).collect();
        assert_eq!(cards.len(), 4, "expected 4 cards, got {out:?}");
        assert!(
            !out.iter().any(|s| (s.top - 310).abs() <= 4),
            "text line must not be detected: {out:?}"
        );
    }

    #[test]
    fn foot_lock_roi_bridges_50px_self_occlusion() {
        let (w, h) = (640, 320);
        let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
        for y in 160..240 {
            for x in 120..500 {
                set_px(&mut buf, w, x, y, [0x24, 0x26, 0x28]);
            }
        }
        // Pet body covers x=285..335 (50px right in the middle of the platform!).
        let probe = PetProbePx {
            left: 285,
            top: 90,
            right: 335,
            bottom: 160,
            support_y: Some(160),
            is_grounded: true,
        };
        let mut roi = Vec::new();
        scan_pet_roi(&buf, w, h, &[probe], 1.0, false, &mut roi);
        assert!(
            roi.iter()
                .any(|s| (s.top - 160).abs() <= 2 && s.left <= 250 && s.right >= 360),
            "expected bridged shelf across pet body, got {roi:?}"
        );
    }

    #[test]
    fn global_mask_bridges_instead_of_punching_a_hole_and_union_preserves_full_box() {
        let (w, h) = (800, 320);
        let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
        for y in 160..240 {
            for x in 100..700 {
                set_px(&mut buf, w, x, y, [0x24, 0x26, 0x28]);
            }
        }
        let mask = MaskRect {
            left: 350,
            top: 90,
            right: 450,
            bottom: 180,
        };
        let mut ds = DownsampleBuf::default();
        assert!(ds.fill_from_bgra(&buf, w, h));
        let mut global = Vec::new();
        scan_global_fast(&ds, &[mask], 1.0, &mut global);
        assert!(
            global
                .iter()
                .any(|s| (s.top - 160).abs() <= 2 && s.left <= 104 && s.right >= 696),
            "global mask punched a hole instead of bridging: {global:?}"
        );
        let roi = [RawSpan {
            left: 300,
            right: 500,
            top: 160,
            strength: 18,
            from_roi: true,
        }];
        let combined = combine_tiers(&roi, &global, 1.0);
        assert!(
            combined
                .iter()
                .any(|&(l, r, t)| (t - 160).abs() <= 2 && l <= 104 && r >= 696),
            "combine_tiers truncated wide global box: {combined:?}"
        );
    }

    #[test]
    fn benchmark_1080p_global_scan() {
        let (w, h) = (1920, 1080);
        let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
        for i in 0..8 {
            let y0 = 100 + i * 110;
            for y in y0..(y0 + 70) {
                for x in 180..1740 {
                    set_px(&mut buf, w, x, y, [0x1e, 0x1f, 0x20]);
                }
            }
        }
        let mut ds = DownsampleBuf::default();
        let mut out = Vec::new();
        let t0 = Instant::now();
        assert!(ds.fill_from_bgra(&buf, w, h));
        scan_global_fast(&ds, &[], 1.0, &mut out);
        let ms = t0.elapsed().as_secs_f32() * 1000.0;
        eprintln!("1080p universal global scan: {ms:.2} ms ({} edges)", out.len());
        assert!(out.len() >= 8, "expected >= 8 cards detected, got {}", out.len());
        if !cfg!(debug_assertions) {
            assert!(ms <= 6.0, "release scan exceeded 6ms budget: {ms:.2} ms");
        }
    }
}
