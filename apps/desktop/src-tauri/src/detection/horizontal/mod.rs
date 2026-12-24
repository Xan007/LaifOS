mod helpers;

use crate::visual_edges::MaskRect;
use helpers::{
    bgra_rgb, edge_row_uniform, is_masked, max_diff, rgb_luma, verify_image_card,
    HORIZ_UNIFORM_MAX, IMAGE_TOP_RGB_THRESHOLD, PLANE_RGB_THRESHOLD, THIN_RGB_THRESHOLD,
    VERT_FLAT_MAX,
};

pub use helpers::has_box_sides;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HFragment {
    pub left: usize,
    pub right: usize,
    pub top: usize,
    pub strength: u32,
    pub touches_left: bool,
    pub touches_right: bool,
}

const GAP_TOLERANCE_A: usize = 2;
const GAP_TOLERANCE_B: usize = 3;
const MIN_FRAGMENT_KEEP: usize = 8;

#[allow(clippy::too_many_arguments)]
pub fn detect_tile(
    bgra: &[u8],
    w: usize,
    h: usize,
    x0: usize,
    y0: usize,
    x1: usize,
    y1: usize,
    masks: &[MaskRect],
    bg_luma: u8,
) -> Vec<HFragment> {
    let mut out = Vec::new();
    if w < 16 || h < 16 || bgra.len() < w * h * 4 {
        return out;
    }
    let row_start = y0.max(4);
    let row_end = y1.min(h.saturating_sub(4));
    let col_start = x0.max(1);
    let col_end = x1.min(w.saturating_sub(1));
    if col_end <= col_start + 4 || row_end <= row_start {
        return out;
    }

    let push = |out: &mut Vec<HFragment>,
                s: usize,
                e: usize,
                y: usize,
                sum: u32,
                cnt: u32,
                is_card: bool| {
        if e <= s {
            return;
        }
        let touches_left = s <= x0 + 2;
        let touches_right = e + 2 >= x1;
        let len = e - s;
        if len < MIN_FRAGMENT_KEEP && !touches_left && !touches_right {
            return;
        }
        if is_card {
            let left = if touches_left && len < 8 {
                s.saturating_sub(8 - len)
            } else {
                s
            };
            let right = if touches_right && len < 8 {
                e + 8 - len
            } else {
                e
            };
            if !verify_image_card(bgra, w, h, left, right, y, bg_luma) {
                return;
            }
        } else if len >= 8 && !edge_row_uniform(bgra, w, s, e, y) {
            return;
        }
        out.push(HFragment {
            left: s,
            right: e,
            top: y,
            strength: sum.checked_div(cnt).unwrap_or(0),
            touches_left,
            touches_right,
        });
    };

    for y in row_start..row_end {
        let row = |y: usize| &bgra[(y * w + col_start) * 4..(y * w + col_end) * 4];
        if row(y) == row(y - 1) && row(y) == row(y - 2) && row(y) == row(y + 1) {
            continue;
        }
        let (mut start_a, mut last_a, mut gap_a, mut sum_a, mut cnt_a) =
            (None::<usize>, 0usize, 0usize, 0u32, 0u32);
        let (mut start_b, mut last_b, mut gap_b, mut sum_b, mut cnt_b) =
            (None::<usize>, 0usize, 0usize, 0u32, 0u32);

        for x in col_start..col_end {
            if is_masked(masks, x, y) {
                if let Some(s) = start_a.take() {
                    push(&mut out, s, last_a + 1, y, sum_a, cnt_a, false);
                }
                gap_a = 0;
                sum_a = 0;
                cnt_a = 0;
                if let Some(s) = start_b.take() {
                    push(&mut out, s, last_b + 1, y, sum_b, cnt_b, true);
                }
                gap_b = 0;
                sum_b = 0;
                cnt_b = 0;
                continue;
            }

            let m2 = bgra_rgb(bgra, w, x, y - 2);
            let m1 = bgra_rgb(bgra, w, x, y - 1);
            let cy = bgra_rgb(bgra, w, x, y);
            let p1 = bgra_rgb(bgra, w, x, y + 1);
            let p2 = bgra_rgb(bgra, w, x, y + 2);
            let p3 = bgra_rgb(bgra, w, x, y + 3);
            let m1l = bgra_rgb(bgra, w, x - 1, y - 1);
            let m2l = bgra_rgb(bgra, w, x - 1, y - 2);

            let upper_vert_flat = max_diff(m1, m2) <= VERT_FLAT_MAX;
            let upper_horiz_flat =
                max_diff(m1, m1l) <= HORIZ_UNIFORM_MAX && max_diff(m2, m2l) <= HORIZ_UNIFORM_MAX;

            let mut strength_a = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let p2l = bgra_rgb(bgra, w, x - 1, y + 2);
                let lower_vert_flat = max_diff(p3, p2) <= VERT_FLAT_MAX;
                let lower_horiz_flat = max_diff(p2, p2l) <= HORIZ_UNIFORM_MAX;
                if lower_vert_flat && lower_horiz_flat {
                    let step_rgb = max_diff(cy, m1);
                    let p1_step = max_diff(p1, m1);
                    let plane_rgb = max_diff(p2, m1);
                    let entering = rgb_luma(p2).abs_diff(bg_luma) >= rgb_luma(m2).abs_diff(bg_luma);
                    let is_a1 = entering && step_rgb >= 4 && plane_rgb >= PLANE_RGB_THRESHOLD;
                    let is_bordered_card = entering
                        && step_rgb >= 4
                        && step_rgb.max(p1_step) >= PLANE_RGB_THRESHOLD
                        && plane_rgb >= 4;
                    let same_plane = max_diff(m2, p2) <= 4;
                    let is_a2 = same_plane
                        && (step_rgb.min(max_diff(cy, p2)) >= THIN_RGB_THRESHOLD
                            || (step_rgb >= 4
                                && p1_step >= THIN_RGB_THRESHOLD
                                && max_diff(p1, p2) >= 6));
                    let subtle = entering
                        && (4..PLANE_RGB_THRESHOLD).contains(&plane_rgb)
                        && step_rgb >= 4
                        && max_diff(m1, m2) <= 1
                        && max_diff(p2, p3) <= 1;
                    if is_a1 || is_bordered_card || is_a2 || subtle {
                        strength_a = if subtle {
                            step_rgb.max(plane_rgb)
                        } else {
                            step_rgb.max(p1_step).max(plane_rgb)
                        };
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
                if gap_a > GAP_TOLERANCE_A {
                    let s = start_a.take().unwrap();
                    push(&mut out, s, last_a + 1, y, sum_a, cnt_a, false);
                    gap_a = 0;
                    sum_a = 0;
                    cnt_a = 0;
                }
            }

            let mut strength_b = 0u8;
            if upper_vert_flat && upper_horiz_flat {
                let d_top = max_diff(cy, m2).max(max_diff(p1, m2));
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
                if gap_b > GAP_TOLERANCE_B {
                    let s = start_b.take().unwrap();
                    push(&mut out, s, last_b + 1, y, sum_b, cnt_b, true);
                    gap_b = 0;
                    sum_b = 0;
                    cnt_b = 0;
                }
            }
        }
        if let Some(s) = start_a {
            push(&mut out, s, last_a + 1, y, sum_a, cnt_a, false);
        }
        if let Some(s) = start_b {
            push(&mut out, s, last_b + 1, y, sum_b, cnt_b, true);
        }
    }
    out
}
