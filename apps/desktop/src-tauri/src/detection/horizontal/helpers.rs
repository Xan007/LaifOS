use crate::visual_edges::MaskRect;
use super::HFragment;

pub(super) const PLANE_RGB_THRESHOLD: u8 = 8;
pub(super) const THIN_RGB_THRESHOLD: u8 = 9;
pub(super) const IMAGE_TOP_RGB_THRESHOLD: u8 = 14;
const IMAGE_BODY_RGB_THRESHOLD: u8 = 10;
pub(super) const HORIZ_UNIFORM_MAX: u8 = 7;
pub(super) const VERT_FLAT_MAX: u8 = 6;
const MIN_UPPER_UNIFORM_RATIO: f64 = 0.80;
const MIN_EDGE_UNIFORM_RATIO: f64 = 0.82;
const EDGE_HORIZ_UNIFORM_MAX: u8 = 12;
const MIN_IMAGE_CONTINUITY_RATIO: f64 = 0.85;
const MIN_IMAGE_BODY_RATIO: f64 = 0.72;

#[inline]
pub(super) fn bgra_rgb(bgra: &[u8], w: usize, x: usize, y: usize) -> [u8; 3] {
    let i = (y * w + x) * 4;
    [bgra[i + 2], bgra[i + 1], bgra[i]]
}

#[inline]
pub(super) fn max_diff(a: [u8; 3], b: [u8; 3]) -> u8 {
    a[0].abs_diff(b[0])
        .max(a[1].abs_diff(b[1]))
        .max(a[2].abs_diff(b[2]))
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
pub(super) fn rgb_luma(c: [u8; 3]) -> u8 {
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

pub(super) fn edge_row_uniform(bgra: &[u8], w: usize, left: usize, right: usize, y: usize) -> bool {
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

pub(super) fn verify_image_card(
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
        if d0 >= IMAGE_TOP_RGB_THRESHOLD {
            on_row += 1;
        }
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
