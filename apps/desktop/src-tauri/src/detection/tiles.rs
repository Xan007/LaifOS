use super::horizontal::{self, HFragment};
use super::vertical::{self, VFragment};
use crate::capture::{CaptureRect, TILE_H, TILE_W};
use crate::visual_edges::MaskRect;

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

fn select_horizontal(
    mut frags: Vec<HFragment>,
    h: usize,
    min_width: usize,
    masks: &[MaskRect],
    scale: f64,
    pet_centers: &[(i32, i32)],
    box_sides: impl Fn(&HFragment) -> bool,
) -> Vec<[usize; 3]> {
    if frags.is_empty() {
        return Vec::new();
    }
    frags.sort_by_key(|f| (f.top, f.left));

    let max_mask_w = masks
        .iter()
        .map(|m| (m.right - m.left).max(0) as usize)
        .max()
        .unwrap_or(0);
    let mask_gap = max_mask_w + (24.0 * scale).round().max(12.0) as usize;

    // 1) Stitch collinear fragments across tile boundaries (and across pet masks).
    let mut stitched: Vec<HFragment> = Vec::with_capacity(frags.len());
    for f in frags {
        let mut merged = false;
        if let Some(prev) = stitched.last_mut() {
            let same_row = prev.top == f.top;
            let gap = f.left.saturating_sub(prev.right);
            let bridged = gap <= mask_gap
                && masks.iter().any(|m| {
                    m.left <= (prev.right as i32) + 2
                        && m.right >= (f.left as i32) - 2
                        && m.top <= (f.top as i32) + 4
                        && m.bottom >= (prev.top as i32) - 4
                });
            if same_row && (gap <= 3 || bridged) {
                prev.right = prev.right.max(f.right);
                prev.strength = prev.strength.max(f.strength);
                merged = true;
            }
        }
        if !merged {
            stitched.push(f);
        }
    }

    // 2) Apply global minimum width ONLY AFTER stitching across tile boundaries!
    let box_width = (32.0 * scale).round().max(24.0) as usize;
    stitched.retain(|f| {
        let width = f.right.saturating_sub(f.left);
        (width >= min_width && f.strength >= 8) || (width >= box_width && box_sides(f))
    });

    // 3) Merge adjacent rows representing the same physical edge.
    stitched.sort_by_key(|f| (f.top, std::cmp::Reverse(f.right - f.left)));
    let mut row_merged: Vec<HFragment> = Vec::new();
    for f in stitched {
        if let Some(existing) = row_merged.iter_mut().find(|e| {
            e.top.abs_diff(f.top) <= 3 && overlap_ratio(e.left, e.right, f.left, f.right) >= 0.4
        }) {
            existing.left = existing.left.min(f.left);
            existing.right = existing.right.max(f.right);
            existing.strength = existing.strength.max(f.strength);
        } else {
            row_merged.push(f);
        }
    }

    // 4) Vertical NMS.
    let nms_gap = (VERTICAL_NMS_LOGICAL * scale).round().max(3.0) as usize;
    row_merged.sort_by_key(|f| {
        let len = (f.right - f.left) as i64;
        (std::cmp::Reverse(len * (f.strength as i64).max(1)), f.top)
    });
    let mut kept: Vec<HFragment> = Vec::new();
    for cand in row_merged {
        let suppressed = kept.iter_mut().any(|k| {
            if k.top.abs_diff(cand.top) < nms_gap
                && overlap_ratio(k.left, k.right, cand.left, cand.right) >= 0.30
            {
                if cand.top < k.top && k.top - cand.top <= 12 {
                    k.top = cand.top;
                }
                true
            } else {
                false
            }
        });
        if !suppressed {
            kept.push(cand);
        }
    }

    // 5) Spatial band coverage selection up to MAX_EDGES.
    let selected = select_spatial(kept, h, pet_centers);
    selected
        .into_iter()
        .map(|f| [f.left, f.right, f.top])
        .collect()
}

pub fn stitch_and_select_vertical(mut frags: Vec<VFragment>, min_height: usize) -> Vec<GlobalWall> {
    if frags.is_empty() {
        return Vec::new();
    }
    frags.sort_by_key(|f| (f.x, f.top));
    let mut stitched: Vec<VFragment> = Vec::with_capacity(frags.len());
    for f in frags {
        if let Some(prev) = stitched.last_mut() {
            if prev.x == f.x && f.top <= prev.bottom + 4 {
                prev.bottom = prev.bottom.max(f.bottom);
                prev.strength = prev.strength.max(f.strength);
                continue;
            }
        }
        stitched.push(f);
    }
    stitched.retain(|f| f.bottom.saturating_sub(f.top) >= min_height);
    stitched
        .sort_by_key(|f| std::cmp::Reverse((f.bottom - f.top) as i64 * (f.strength as i64).max(1)));
    let mut kept: Vec<GlobalWall> = Vec::new();
    for f in stitched {
        let dup = kept.iter().any(|k| {
            k.x.abs_diff(f.x) <= 3 && overlap_ratio(k.top, k.bottom, f.top, f.bottom) >= 0.35
        });
        if !dup {
            kept.push(GlobalWall {
                x: f.x,
                top: f.top,
                bottom: f.bottom,
                strength: f.strength,
            });
            if kept.len() >= MAX_WALLS {
                break;
            }
        }
    }
    kept
}

fn select_spatial(
    candidates: Vec<HFragment>,
    h: usize,
    pet_centers: &[(i32, i32)],
) -> Vec<HFragment> {
    if candidates.len() <= MAX_EDGES {
        let mut out = candidates;
        out.sort_by_key(|f| (f.top, f.left));
        return out;
    }
    let score = |r: &HFragment| -> i64 {
        let len = (r.right - r.left) as i64;
        let cx = ((r.left + r.right) / 2) as i32;
        let cy = r.top as i32;
        let prox = if pet_centers.is_empty() {
            0
        } else {
            let d = pet_centers
                .iter()
                .map(|&(px, py)| ((cx - px).abs() + (cy - py).abs()) as i64)
                .min()
                .unwrap_or(1000);
            (400 - d).max(0) * 4
        };
        len * (r.strength as i64).max(1) + prox
    };
    let band_h = (h / 3).max(1);
    let mut bands: [Vec<HFragment>; 3] = [Vec::new(), Vec::new(), Vec::new()];
    for c in candidates {
        bands[(c.top / band_h).min(2)].push(c);
    }
    for b in &mut bands {
        b.sort_by_key(|c| std::cmp::Reverse(score(c)));
    }
    let quota = MAX_EDGES / 3;
    let mut selected = Vec::with_capacity(MAX_EDGES);
    let mut overflow = Vec::new();
    for b in bands {
        for (i, c) in b.into_iter().enumerate() {
            if i < quota {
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
    selected.sort_by_key(|f| (f.top, f.left));
    selected
}

fn overlap_ratio(al: usize, ar: usize, bl: usize, br: usize) -> f64 {
    let inter = ar.min(br).saturating_sub(al.max(bl)) as f64;
    let min_len = (ar - al).min(br - bl).max(1) as f64;
    inter / min_len
}

fn estimate_bg_luma_bgra(bgra: &[u8], w: usize, h: usize) -> u8 {
    let total = w * h;
    if total == 0 || bgra.len() < total * 4 {
        return 30;
    }
    let mut bins = [0u32; 256];
    let step = (total / 4096).max(1);
    for i in (0..total).step_by(step) {
        let p = i * 4;
        let l = (((bgra[p + 2] as u16) * 77 + (bgra[p + 1] as u16) * 150 + (bgra[p] as u16) * 29)
            >> 8) as u8;
        bins[l as usize] += 1;
    }
    bins.iter()
        .enumerate()
        .max_by_key(|&(_, c)| c)
        .map(|(i, _)| i as u8)
        .unwrap_or(30)
}

#[test]
fn preserves_close_rows_and_joins_tile_seams() {
    let frag = |left, right, top| HFragment {
        left,
        right,
        top,
        strength: 20,
        touches_left: false,
        touches_right: false,
    };
    let edges = select_horizontal(
        vec![
            frag(216, 256, 100),
            frag(256, 296, 100),
            frag(216, 296, 112),
        ],
        400,
        64,
        &[],
        1.0,
        &[],
        |_| false,
    );
    assert!(edges.contains(&[216, 296, 100]));
    assert!(edges.contains(&[216, 296, 112]));
}

#[test]
fn active_grid_detects_a_single_pixel_line_and_removes_it_on_partial_refresh() {
    let mut grid = TileGrid::default();
    let mut pixels = vec![30; 512 * 256 * 4];
    let range = (127 * 512 + 216) * 4..(127 * 512 + 296) * 4;
    pixels[range.clone()].fill(46);
    let (edges, _) = grid.update(&pixels, 512, 256, &[], true, &[], 1.0, &[]);
    assert!(
        edges
            .iter()
            .any(|e| e[0] <= 217 && e[1] >= 295 && e[2] == 127),
        "{edges:?}"
    );
    pixels[range].fill(30);
    let change = CaptureRect {
        left: 216,
        right: 296,
        top: 127,
        bottom: 128,
    };
    let (edges, _) = grid.update(&pixels, 512, 256, &[change], false, &[], 1.0, &[]);
    assert!(edges.is_empty());
    assert_eq!(grid.last_dirty_tiles, 4);
}

#[test]
fn detects_both_column_parities_and_short_tails_across_tile_rows() {
    let mut grid = TileGrid::default();
    let mut pixels = vec![30; 512 * 256 * 4];
    for y in 120..204 {
        for x in [120, 257, 300, 301] {
            let index = (y * 512 + x) * 4;
            pixels[index..index + 4].fill(46);
        }
    }
    let (_, walls) = grid.update(&pixels, 512, 256, &[], true, &[], 1.0, &[]);
    for x in [120, 257, 300] {
        assert!(
            walls
                .iter()
                .any(|wall| wall.x == x && wall.top == 120 && wall.bottom == 204),
            "{walls:?}"
        );
    }
}

#[test]
fn faint_box_crossing_a_tile_seam_requires_visible_sides() {
    let mut grid = TileGrid::default();
    let mut pixels = vec![24; 512 * 256 * 4];
    for y in 64..104 {
        let inset = 8usize.saturating_sub(y - 64);
        pixels[(y * 512 + 228 + inset) * 4..(y * 512 + 284 - inset) * 4].fill(30);
    }
    pixels[(150 * 512 + 100) * 4..(150 * 512 + 350) * 4].fill(30);
    let (edges, _) = grid.update(&pixels, 512, 256, &[], true, &[], 1., &[]);
    assert!(
        edges
            .iter()
            .any(|e| e[2] == 64 && e[0] <= 237 && e[1] >= 275),
        "{edges:?}"
    );
    assert!(!edges.iter().any(|e| e[2] == 150));
}

#[test]
fn debug_guides_cannot_sustain_a_removed_box() {
    let mut grid = TileGrid::default();
    let mut pixels = vec![24; 512 * 256 * 4];
    for y in 100..160 {
        pixels[(y * 512 + 60) * 4..(y * 512 + 440) * 4].fill(52);
    }
    let (edges, _) = grid.update(&pixels, 512, 256, &[], true, &[], 1., &[]);
    assert!(edges.iter().any(|e| e[2] == 100));
    pixels.fill(24);
    for x in (60..440).step_by(13) {
        for y in 92..95 {
            pixels[(y * 512 + x) * 4..(y * 512 + x + 3) * 4].fill(180);
        }
    }
    let dirty = CaptureRect {
        left: 60,
        right: 440,
        top: 92,
        bottom: 160,
    };
    let (edges, _) = grid.update(&pixels, 512, 256, &[dirty], false, &[], 1., &[]);
    assert!(edges.is_empty(), "{edges:?}");
}

#[test]
fn detects_subtle_bordered_dark_card_top_only_and_rejects_text_runs() {
    let mut grid = TileGrid::default();
    let mut pixels = vec![24u8; 512 * 256 * 4];
    // Dark card: bg=24, subtle interior=30, subtle 1px border=36 (formerly fell in dead zone).
    for y in 60..130 {
        for x in 80..360 {
            let v = if y == 60 || y == 129 || x == 80 || x == 359 {
                36
            } else {
                30
            };
            pixels[(y * 512 + x) * 4..(y * 512 + x + 1) * 4].fill(v);
        }
    }
    // Simulated text line at y=180: alternating bright glyph strokes (2px) and dark gaps (2px).
    for x in (80..360).step_by(4) {
        for dx in 0..2 {
            pixels[(180 * 512 + x + dx) * 4..(180 * 512 + x + dx + 1) * 4].fill(210);
        }
    }
    let (edges, _) = grid.update(&pixels, 512, 256, &[], true, &[], 1.0, &[]);
    assert!(
        edges
            .iter()
            .any(|e| e[2] == 60 && e[0] <= 82 && e[1] >= 358),
        "expected subtle bordered card top at y=60, got {edges:?}"
    );
    assert!(
        !edges.iter().any(|e| (127..=131).contains(&e[2])),
        "card bottom border should not be emitted as a platform: {edges:?}"
    );
    assert!(
        !edges.iter().any(|e| (178..=182).contains(&e[2])),
        "text line should not be emitted as a platform: {edges:?}"
    );
}
