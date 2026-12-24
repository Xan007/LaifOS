use super::{color_dist, RawSpan};
use crate::visual_edges::MaskRect;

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

pub(super) struct Img<'a> {
    pub data: &'a [u8],
    pub rgb: Option<&'a [[u8; 3]]>,
    pub w: usize,
    pub h: usize,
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
pub(super) fn scan_region(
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
    let mut y = rs;
    while y < re {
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
            let q1_diff = color_dist(img.px(cs + (ce - cs) / 4, y - 2), img.px(cs + (ce - cs) / 4, y));
            let q3_diff = color_dist(
                img.px(cs + ((ce - cs) * 3) / 4, y - 2),
                img.px(cs + ((ce - cs) * 3) / 4, y),
            );
            if q1_diff <= 2 && q3_diff <= 2 && row_noise(img, cs, ce, y, 24) <= 1 {
                y += 1;
                continue;
            }
        }

        let (mut start, mut last, mut gap, mut sum, mut cnt, mut has_card) =
            (None::<usize>, 0usize, 0usize, 0u32, 0u32, false);
        let mut x = cs;
        while x < ce {
            let px_x = (x as i32) * coord_scale;
            let px_y = (y as i32) * coord_scale;
            if !masks.is_empty() && masked(masks, px_x, px_y) {
                if let Some(s) = start.take() {
                    emit_if_valid(img, s, last + 1, y, sum, cnt, has_card, min_width_px, coord_scale, image_offsets, from_roi, out);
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

                if bot_flat && d_plane >= 7 && d_edge >= 4 {
                    strength = d_plane.max(d_edge);
                } else if bot_flat && d_cy_m >= 8 && color_dist(cy, p2) >= 8 {
                    strength = d_cy_m;
                } else if bot_flat && d_p1_m >= 8 && color_dist(p1, p2) >= 8 {
                    strength = d_p1_m;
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
                        emit_if_valid(img, s, last + 1, y, sum, cnt, has_card, min_width_px, coord_scale, image_offsets, from_roi, out);
                    }
                    gap = 0;
                    sum = 0;
                    cnt = 0;
                    has_card = false;
                }
            }
            x += 1;
        }
        if let Some(s) = start {
            emit_if_valid(img, s, last + 1, y, sum, cnt, has_card, min_width_px, coord_scale, image_offsets, from_roi, out);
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
    let below_noise = row_noise(img, left, right, y + 2, step);
    let edge_noise = row_noise(img, left, right, y, step);
    if below_noise <= 3 && edge_noise <= 10 {
        // Profile 1 or Profile 2 verified.
    } else if has_card_hint && verify_image_body(img, left, right, y, image_offsets) {
        // Profile 3 verified.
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
