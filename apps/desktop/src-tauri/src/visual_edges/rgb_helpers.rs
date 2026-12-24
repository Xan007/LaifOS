use super::types::{
    Candidate, MaskRect, DOWNSCALE, HORIZ_UNIFORM_MAX, IMAGE_BODY_RGB_THRESHOLD,
    IMAGE_TOP_RGB_THRESHOLD, MAX_EDGES, MIN_IMAGE_BODY_RATIO, MIN_IMAGE_CONTINUITY_RATIO,
    MIN_UPPER_UNIFORM_RATIO,
};

#[inline]
pub(super) fn rgb_to_luma(r: u8, g: u8, b: u8) -> u8 {
    (((r as u16) * 77 + (g as u16) * 150 + (b as u16) * 29) >> 8) as u8
}

#[inline]
pub(super) fn is_masked(masks: &[MaskRect], x: usize, y: usize) -> bool {
    let xi = x as i32;
    let yi = y as i32;
    masks
        .iter()
        .any(|m| xi >= m.left && xi < m.right && yi >= m.top && yi < m.bottom)
}

#[inline]
pub(super) fn max_channel_diff(a: [u8; 3], b: [u8; 3]) -> u8 {
    a[0].abs_diff(b[0])
        .max(a[1].abs_diff(b[1]))
        .max(a[2].abs_diff(b[2]))
}

pub(super) fn upper_band_uniform(rgb: &[[u8; 3]], w: usize, left: usize, right: usize, y: usize) -> bool {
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

pub(super) fn lower_band_uniform(rgb: &[[u8; 3]], w: usize, left: usize, right: usize, y: usize) -> bool {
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
pub(super) fn verify_profile_b_card(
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

    let above_avg = (above_luma_sum / total as u64) as u8;
    let body_avg = (body_luma_sum / body_total as u64) as u8;
    let has_texture =
        body_tex_total > 0 && (body_textured as f64) / (body_tex_total as f64) >= 0.15;
    has_texture || body_avg.abs_diff(bg_luma) >= above_avg.abs_diff(bg_luma)
}

pub(super) fn bridge_masked_spans(spans: Vec<Candidate>, masks: &[MaskRect], scale: f64) -> Vec<Candidate> {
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

pub(super) fn overlap_ratio_usize(a_left: usize, a_right: usize, b_left: usize, b_right: usize) -> f64 {
    let inter = a_right.min(b_right).saturating_sub(a_left.max(b_left)) as f64;
    let min_len = (a_right - a_left).min(b_right - b_left).max(1) as f64;
    inter / min_len
}

pub(super) fn estimate_bg_luma(luma: &[u8]) -> u8 {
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

pub(super) fn select_with_spatial_coverage(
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
        bands[(c.top / band_h).min(2)].push(c);
    }
    for band in &mut bands {
        band.sort_by_key(|c| std::cmp::Reverse(score(c)));
    }

    let quota = MAX_EDGES / 3;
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
