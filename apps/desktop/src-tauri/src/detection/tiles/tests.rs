use super::select::select_horizontal;
use super::TileGrid;
use crate::capture::CaptureRect;
use crate::detection::horizontal::HFragment;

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
