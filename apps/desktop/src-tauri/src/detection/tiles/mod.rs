mod select;
#[cfg(test)]
mod tests;

pub use select::stitch_and_select_vertical;

use super::horizontal::{self, HFragment};
use super::vertical::{self, VFragment};
use crate::capture::{CaptureRect, TILE_H, TILE_W};
use crate::visual_edges::MaskRect;
use select::{estimate_bg_luma_bgra, select_horizontal};

pub const MIN_LOGICAL_WIDTH: f64 = 64.0;
pub const MIN_LOGICAL_WALL_HEIGHT: f64 = 80.0;
pub const VERTICAL_NMS_LOGICAL: f64 = 3.0;
pub const MAX_EDGES: usize = 64;
pub const MAX_WALLS: usize = 24;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct GlobalWall {
    pub x: usize,
    pub top: usize,
    pub bottom: usize,
    pub strength: u32,
}

#[derive(Default)]
pub struct TileGrid {
    width: usize,
    height: usize,
    tiles_x: usize,
    tiles_y: usize,
    h_tiles: Vec<Vec<HFragment>>,
    v_tiles: Vec<Vec<VFragment>>,
    pub last_dirty_tiles: usize,
}

impl TileGrid {
    pub fn clear(&mut self) {
        self.width = 0;
        self.height = 0;
        self.tiles_x = 0;
        self.tiles_y = 0;
        self.h_tiles.clear();
        self.v_tiles.clear();
        self.last_dirty_tiles = 0;
    }

    fn ensure_dims(&mut self, w: usize, h: usize) {
        if self.width == w && self.height == h {
            return;
        }
        self.width = w;
        self.height = h;
        self.tiles_x = w.div_ceil(TILE_W);
        self.tiles_y = h.div_ceil(TILE_H);
        let total = self.tiles_x * self.tiles_y;
        self.h_tiles = vec![Vec::new(); total];
        self.v_tiles = vec![Vec::new(); total];
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        bgra: &[u8],
        w: usize,
        h: usize,
        dirty_rects: &[CaptureRect],
        full_refresh: bool,
        masks: &[MaskRect],
        scale: f64,
        pet_centers: &[(i32, i32)],
    ) -> (Vec<[usize; 3]>, Vec<GlobalWall>) {
        self.ensure_dims(w, h);
        let bg_luma = estimate_bg_luma_bgra(bgra, w, h);

        let mut dirty_count = 0usize;
        if full_refresh {
            for ty in 0..self.tiles_y {
                for tx in 0..self.tiles_x {
                    self.run_tile(bgra, w, h, tx, ty, masks, bg_luma);
                    dirty_count += 1;
                }
            }
        } else {
            let mut visited = vec![false; self.tiles_x * self.tiles_y];
            for r in dirty_rects {
                let tx0 = ((r.left - 4).max(0) as usize) / TILE_W;
                let tx1 = (((r.right + 4).max(0) as usize).saturating_sub(1) / TILE_W)
                    .min(self.tiles_x.saturating_sub(1));
                let ty0 = ((r.top - 32).max(0) as usize) / TILE_H;
                let ty1 = (((r.bottom + 4).max(0) as usize).saturating_sub(1) / TILE_H)
                    .min(self.tiles_y.saturating_sub(1));
                for ty in ty0..=ty1 {
                    for tx in tx0..=tx1 {
                        let idx = ty * self.tiles_x + tx;
                        if !visited[idx] {
                            visited[idx] = true;
                            self.run_tile(bgra, w, h, tx, ty, masks, bg_luma);
                            dirty_count += 1;
                        }
                    }
                }
            }
        }
        self.last_dirty_tiles = dirty_count;

        let min_width = (MIN_LOGICAL_WIDTH * scale).round().max(32.0) as usize;
        let min_wall_h = (MIN_LOGICAL_WALL_HEIGHT * scale).round().max(48.0) as usize;

        let all_h: Vec<HFragment> = self
            .h_tiles
            .iter()
            .flat_map(|v| v.iter().copied())
            .collect();
        let all_v: Vec<VFragment> = self
            .v_tiles
            .iter()
            .flat_map(|v| v.iter().copied())
            .collect();

        let horiz = select_horizontal(all_h, h, min_width, masks, scale, pet_centers, |f| {
            horizontal::has_box_sides(bgra, w, h, f, scale)
        });
        let walls = stitch_and_select_vertical(all_v, min_wall_h);
        (horiz, walls)
    }

    #[allow(clippy::too_many_arguments)]
    fn run_tile(
        &mut self,
        bgra: &[u8],
        w: usize,
        h: usize,
        tx: usize,
        ty: usize,
        masks: &[MaskRect],
        bg_luma: u8,
    ) {
        let x0 = tx * TILE_W;
        let x1 = (x0 + TILE_W).min(w);
        let y0 = ty * TILE_H;
        let y1 = (y0 + TILE_H).min(h);
        let idx = ty * self.tiles_x + tx;
        self.h_tiles[idx] = horizontal::detect_tile(bgra, w, h, x0, y0, x1, y1, masks, bg_luma);
        let mut walls = vertical::detect_tile(bgra, w, h, x0, y0, x1, y1);
        for m in masks {
            if m.left >= x1 as i32
                || m.right <= x0 as i32
                || m.top >= y1 as i32
                || m.bottom <= y0 as i32
            {
                continue;
            }
            let top = m.top.max(0) as usize;
            let bottom = m.bottom.max(0) as usize;
            let mut clipped = Vec::with_capacity(walls.len());
            for f in walls {
                if (f.x as i32) < m.left
                    || f.x as i32 >= m.right
                    || f.bottom <= top
                    || f.top >= bottom
                {
                    clipped.push(f);
                } else {
                    if f.top < top {
                        clipped.push(VFragment { bottom: top, ..f });
                    }
                    if f.bottom > bottom {
                        clipped.push(VFragment { top: bottom, ..f });
                    }
                }
            }
            walls = clipped;
        }
        self.v_tiles[idx] = walls;
    }
}
