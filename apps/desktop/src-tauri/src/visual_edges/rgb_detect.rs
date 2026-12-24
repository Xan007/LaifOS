use super::rgb_helpers::{
    bridge_masked_spans, estimate_bg_luma, is_masked, lower_band_uniform, max_channel_diff,
    overlap_ratio_usize, select_with_spatial_coverage, upper_band_uniform, verify_profile_b_card,
};
use super::types::{
    Candidate, MaskRect, DOWNSCALE, HORIZ_UNIFORM_MAX, IMAGE_TOP_RGB_THRESHOLD, MIN_GAP_TOLERANCE,
    MIN_LOGICAL_WIDTH_B, PLANE_RGB_THRESHOLD, THIN_RGB_THRESHOLD, VERTICAL_NMS_LOGICAL,
    VERTICAL_NMS_OVERLAP, VERT_FLAT_MAX,
};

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
        rows.push(Candidate {
            left: start,
            right: end,
            top: y,
            strength: strength_sum.checked_div(count).unwrap_or(0),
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
        rows.push(Candidate {
            left: start,
            right: end,
            top: y,
            strength: strength_sum.checked_div(count).unwrap_or(0),
        });
    }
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
        let (mut start_a, mut last_a, mut gap_a, mut sum_a, mut cnt_a) =
            (None::<usize>, 0usize, 0usize, 0u32, 0u32);
        let (mut start_b, mut last_b, mut gap_b, mut sum_b, mut cnt_b) =
            (None::<usize>, 0usize, 0usize, 0u32, 0u32);

        for x in 1..(w - 1) {
            if is_masked(masks, x, y) {
                if let Some(s) = start_a.take() {
                    push_profile_a_span(&mut rows, rgb, w, s, last_a + 1, y, sum_a, cnt_a, min_width_a);
                }
                gap_a = 0;
                sum_a = 0;
                cnt_a = 0;
                if let Some(s) = start_b.take() {
                    push_profile_b_span(&mut rows, rgb, luma, w, h, s, last_b + 1, y, sum_b, cnt_b, min_width_b, bg_luma);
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
            let upper_horiz_flat = max_channel_diff(rgb[idx_m1], rgb[idx_m1 - 1]) <= HORIZ_UNIFORM_MAX
                && max_channel_diff(rgb[idx_m2], rgb[idx_m2 - 1]) <= HORIZ_UNIFORM_MAX;

            let mut strength_a = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let lower_vert_flat = max_channel_diff(rgb[idx_p3], rgb[idx_p2]) <= VERT_FLAT_MAX;
                let lower_horiz_flat = max_channel_diff(rgb[idx_p2], rgb[idx_p2 - 1]) <= HORIZ_UNIFORM_MAX;
                if lower_vert_flat && lower_horiz_flat {
                    let bg = rgb[idx_m1];
                    let step_rgb = max_channel_diff(rgb[idx_y], bg);
                    let plane_rgb = max_channel_diff(rgb[idx_p2], bg);
                    let entering_box = luma[idx_p2].abs_diff(bg_luma) >= luma[idx_m2].abs_diff(bg_luma);
                    let is_a1 = entering_box && step_rgb >= PLANE_RGB_THRESHOLD && plane_rgb >= PLANE_RGB_THRESHOLD;
                    let is_a2 = step_rgb >= THIN_RGB_THRESHOLD && max_channel_diff(rgb[idx_y], rgb[idx_p2]) >= 8;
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
                    push_profile_a_span(&mut rows, rgb, w, s, last_a + 1, y, sum_a, cnt_a, min_width_a);
                    gap_a = 0;
                    sum_a = 0;
                    cnt_a = 0;
                }
            }

            let mut strength_b = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let bg = rgb[idx_m2];
                let d_top = max_channel_diff(rgb[idx_y], bg).max(max_channel_diff(rgb[idx_p1], bg));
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
                    push_profile_b_span(&mut rows, rgb, luma, w, h, s, last_b + 1, y, sum_b, cnt_b, min_width_b, bg_luma);
                    gap_b = 0;
                    sum_b = 0;
                    cnt_b = 0;
                }
            }
        }
        if let Some(s) = start_a {
            push_profile_a_span(&mut rows, rgb, w, s, last_a + 1, y, sum_a, cnt_a, min_width_a);
        }
        if let Some(s) = start_b {
            push_profile_b_span(&mut rows, rgb, luma, w, h, s, last_b + 1, y, sum_b, cnt_b, min_width_b, bg_luma);
        }
    }

    let mut rows = bridge_masked_spans(rows, masks, scale);
    rows.sort_by_key(|r| (r.top, std::cmp::Reverse(r.right - r.left)));
    let mut merged: Vec<Candidate> = Vec::new();
    for r in rows {
        if let Some(existing) = merged.iter_mut().find(|e| {
            e.top.abs_diff(r.top) <= 3 && overlap_ratio_usize(e.left, e.right, r.left, r.right) >= 0.4
        }) {
            existing.left = existing.left.min(r.left);
            existing.right = existing.right.max(r.right);
            existing.strength = existing.strength.max(r.strength);
        } else {
            merged.push(r);
        }
    }

    let nms_gap = ((VERTICAL_NMS_LOGICAL * scale) / DOWNSCALE as f64).round().max(8.0) as usize;
    merged.sort_by_key(|r| {
        let len = (r.right - r.left) as i64;
        (std::cmp::Reverse(len * (r.strength as i64).max(1)), r.top)
    });
    let mut nms_kept: Vec<Candidate> = Vec::new();
    for cand in merged {
        let suppressed = nms_kept.iter_mut().any(|kept| {
            if kept.top.abs_diff(cand.top) < nms_gap
                && overlap_ratio_usize(kept.left, kept.right, cand.left, cand.right) >= VERTICAL_NMS_OVERLAP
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

    let mut final_edges = select_with_spatial_coverage(nms_kept, h, pet_centers);
    final_edges.sort_by_key(|r| (r.top, r.left));
    final_edges.into_iter().map(|c| [c.left, c.right, c.top]).collect()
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
