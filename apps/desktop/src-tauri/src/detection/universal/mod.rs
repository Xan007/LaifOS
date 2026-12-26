mod scan;
mod tiers;
#[cfg(test)]
mod tests;

pub use tiers::{combine_tiers, scan_global_fast, scan_pet_roi, scan_walls_fast};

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

impl PetProbePx {
    pub fn mask(&self, scale: f64) -> crate::visual_edges::MaskRect {
        let pad = (4. * scale).round() as i32;
        crate::visual_edges::MaskRect {
            left: self.left - pad, top: self.top - pad,
            right: self.right + pad, bottom: self.bottom + pad,
        }
    }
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
            let row1 = &bgra[r0 + stride..r0 + stride + dw * 8];
            let dst = &mut self.rgb[dy * dw..(dy + 1) * dw];
            for dx in 0..dw {
                let p0 = dx * 8;
                let p1 = p0 + 4;
                // Include both scanlines. Dropping the odd one erases 1px rules on scroll.
                let channel = |i: usize| {
                    ((row0[p0 + i] as u16 + row0[p1 + i] as u16
                        + row1[p0 + i] as u16 + row1[p1 + i] as u16) >> 2) as u8
                };
                dst[dx] = [channel(2), channel(1), channel(0)];
            }
        }
        true
    }
}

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
