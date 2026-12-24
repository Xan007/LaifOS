use crate::visual_edges::MaskRect;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HFragment {
    pub left: usize,
    pub right: usize,
    pub top: usize,
    pub strength: u32,
    pub touches_left: bool,
    pub touches_right: bool,
}

const PLANE_RGB_THRESHOLD: u8 = 8;
const THIN_RGB_THRESHOLD: u8 = 9;
const IMAGE_TOP_RGB_THRESHOLD: u8 = 14;
const IMAGE_BODY_RGB_THRESHOLD: u8 = 10;
const HORIZ_UNIFORM_MAX: u8 = 7;
const VERT_FLAT_MAX: u8 = 6;
const MIN_UPPER_UNIFORM_RATIO: f64 = 0.80;
const MIN_EDGE_UNIFORM_RATIO: f64 = 0.82;
const EDGE_HORIZ_UNIFORM_MAX: u8 = 12;
const MIN_IMAGE_CONTINUITY_RATIO: f64 = 0.85;
const MIN_IMAGE_BODY_RATIO: f64 = 0.72;
const GAP_TOLERANCE_A: usize = 2;
const GAP_TOLERANCE_B: usize = 3;
const MIN_FRAGMENT_KEEP: usize = 8;

#[inline]
fn bgra_rgb(bgra: &[u8], w: usize, x: usize, y: usize) -> [u8; 3] {
    let i = (y * w + x) * 4;
    [bgra[i + 2], bgra[i + 1], bgra[i]]
}

#[inline]
fn max_diff(a: [u8; 3], b: [u8; 3]) -> u8 {
    a[0].abs_diff(b[0])
        .max(a[1].abs_diff(b[1]))
        .max(a[2].abs_diff(b[2]))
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
fn rgb_luma(c: [u8; 3]) -> u8 {
    (((c[0] as u16) * 77 + (c[1] as u16) * 150 + (c[2] as u16) * 29) >> 8) as u8
}

fn upper_band_uniform(bgra: &[u8], w: usize, left: usize, right: usize, y: usize) -> bool {
    if y < 2 {
        return false;
    }
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 {
        return false;
    }
    let mut uniform = 0usize;
    let total = end - start;
    for x in start..end {
        let ok1 = max_diff(bgra_rgb(bgra, w, x, y - 1), bgra_rgb(bgra, w, x - 1, y - 1))
            <= HORIZ_UNIFORM_MAX;
        let ok2 = max_diff(bgra_rgb(bgra, w, x, y - 2), bgra_rgb(bgra, w, x - 1, y - 2))
            <= HORIZ_UNIFORM_MAX;
        if ok1 && ok2 {
            uniform += 1;
        }
    }
    (uniform as f64) / (total as f64) >= MIN_UPPER_UNIFORM_RATIO
}

// A real UI border or solid box top has a horizontally continuous color along row y.
// Text baselines/x-heights alternate rapidly between glyph and background pixels.
fn edge_row_uniform(bgra: &[u8], w: usize, left: usize, right: usize, y: usize) -> bool {
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 {
        return true;
    }
    let mut uniform = 0usize;
    let total = end - start;
    for x in start..end {
        if max_diff(bgra_rgb(bgra, w, x, y), bgra_rgb(bgra, w, x - 1, y)) <= EDGE_HORIZ_UNIFORM_MAX {
            uniform += 1;
        }
    }
    (uniform as f64) / (total as f64) >= MIN_EDGE_UNIFORM_RATIO
}

fn verify_image_card(
    bgra: &[u8],
    w: usize,
    h: usize,
    left: usize,
    right: usize,
    y: usize,
    bg_luma: u8,
) -> bool {
    if y < 2 || y + 8 >= h {
        return false;
    }
    let start = left.max(1);
    let end = right.min(w - 1);
    if end <= start + 2 || !upper_band_uniform(bgra, w, start, end, y) {
        return false;
    }
    let total = end - start;
    let mut continuous = 0usize;
    let mut on_row = 0usize;
    let mut above_luma_sum = 0u64;
    for x in start..end {
        let bg = bgra_rgb(bgra, w, x, y - 2);
        above_luma_sum += rgb_luma(bg) as u64;
        let d0 = max_diff(bgra_rgb(bgra, w, x, y), bg);
        let d1 = max_diff(bgra_rgb(bgra, w, x, y + 1), bg);
        if d0 >= IMAGE_TOP_RGB_THRESHOLD { on_row += 1; }
        if d0.max(d1) >= IMAGE_TOP_RGB_THRESHOLD {
            continuous += 1;
        }
    }
    if on_row * 2 < total || (continuous as f64) / (total as f64) < MIN_IMAGE_CONTINUITY_RATIO {
        return false;
    }
    let offsets = [8usize, 20, 32];
    let step = (total / 40).max(1);
    let mut body_diff = 0usize;
    let mut body_total = 0usize;
    let mut body_luma_sum = 0u64;
    let mut body_tex = 0usize;
    let mut body_tex_total = 0usize;
    for &dy in &offsets {
        if y + dy >= h {
            continue;
        }
        for x in (start..end).step_by(step) {
            let px = bgra_rgb(bgra, w, x, y + dy);
            let bg = bgra_rgb(bgra, w, x, y - 2);
            body_total += 1;
            body_luma_sum += rgb_luma(px) as u64;
            if max_diff(px, bg) >= IMAGE_BODY_RGB_THRESHOLD {
                body_diff += 1;
            }
            if x > start {
                body_tex_total += 1;
                if max_diff(px, bgra_rgb(bgra, w, x - 1, y + dy)) > HORIZ_UNIFORM_MAX {
                    body_tex += 1;
                }
            }
        }
    }
    if body_total == 0 || (body_diff as f64) / (body_total as f64) < MIN_IMAGE_BODY_RATIO {
        return false;
    }
    let above_avg = (above_luma_sum / total as u64) as u8;
    let body_avg = (body_luma_sum / body_total as u64) as u8;
    let textured = body_tex_total > 0 && (body_tex as f64) / (body_tex_total as f64) >= 0.15;
    textured || body_avg.abs_diff(bg_luma) >= above_avg.abs_diff(bg_luma)
}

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
            // A seam is not evidence of a card. Sample across the seam for short fragments.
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
        // All profiles require a change relative to one of the two preceding rows.
        let row = |y: usize| &bgra[(y * w + col_start) * 4..(y * w + col_end) * 4];
        if row(y) == row(y - 1) && row(y) == row(y - 2) && row(y) == row(y + 1) {
            continue;
        }
        let mut start_a: Option<usize> = None;
        let mut last_a = 0usize;
        let mut gap_a = 0usize;
        let mut sum_a = 0u32;
        let mut cnt_a = 0u32;

        let mut start_b: Option<usize> = None;
        let mut last_b = 0usize;
        let mut gap_b = 0usize;
        let mut sum_b = 0u32;
        let mut cnt_b = 0u32;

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

            // Family A1 (plane change) & Family A2 (thin 1-2px border / bordered box top).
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
                    // Solid plane transition (including 1px anti-aliased top edge).
                    let is_a1 = entering && step_rgb >= 4 && plane_rgb >= PLANE_RGB_THRESHOLD;
                    // Bordered card top: visible border + subtle interior fill difference.
                    let is_bordered_card = entering
                        && step_rgb >= 4
                        && step_rgb.max(p1_step) >= PLANE_RGB_THRESHOLD
                        && plane_rgb >= 4;
                    // Standalone 1-2px horizontal divider (same plane above & below).
                    let same_plane = max_diff(m2, p2) <= 4;
                    let is_a2 = same_plane
                        && (step_rgb.min(max_diff(cy, p2)) >= THIN_RGB_THRESHOLD
                            || (step_rgb >= 4
                                && p1_step >= THIN_RGB_THRESHOLD
                                && max_diff(p1, p2) >= 6));
                    // Faint solid fills need geometric side confirmation after tile stitching.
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

            // Family C (image / thumbnail / banner card top edge).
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

// Look for both sides of a box below its rounded top corners. A plain separator,
// a single glyph or a weak full-width gradient does not qualify.
pub fn has_box_sides(bgra: &[u8], w: usize, h: usize, f: &HFragment, scale: f64) -> bool {
    let radius = (16.0 * scale).round().clamp(10.0, 36.0) as usize;
    let y = f.top;
    let offsets = [radius, radius + 4, radius + 8];
    if y + offsets[2] >= h || f.right > w || f.left >= f.right {
        return false;
    }
    let side = |edge: usize| {
        let start = edge.saturating_sub(radius + 4).max(1);
        let end = (edge + radius + 4).min(w.saturating_sub(1));
        (start..=end).any(|x| {
            offsets.iter().all(|dy| {
                let at = bgra_rgb(bgra, w, x, y + dy);
                let before = bgra_rgb(bgra, w, x - 1, y + dy);
                max_diff(at, before) >= 4
            })
        })
    };
    side(f.left) && side(f.right)
}
