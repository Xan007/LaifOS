use super::scanner::EdgeScanner;
use super::types::MaskRect;
use crate::detection::tiles::TileGrid;
use crate::detection::universal::PetProbePx;

#[test]
fn invalidates_immediately_on_scroll() {
    let mut scanner = EdgeScanner::default();
    assert!(scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false).is_empty());
    assert_eq!(scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false).len(), 1);
    assert!(scanner.update_mapped(vec![(100, 500, 360)], 1.0, &[], true).is_empty());
    let settled = scanner.update_mapped(vec![(100, 500, 360)], 1.0, &[], false);
    assert_eq!(settled.len(), 1);
    assert_eq!(settled[0].top, 360);
}

#[test]
fn stable_ids_across_small_vertical_jitter() {
    let mut scanner = EdgeScanner::default();
    assert!(scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false).is_empty());
    let second = scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false);
    assert_eq!(second.len(), 1);
    let stable_id = second[0].id;
    let third = scanner.update_mapped(vec![(102, 498, 202)], 1.0, &[], false);
    assert_eq!(third.len(), 1);
    assert_eq!(third[0].id, stable_id);
    assert_eq!(third[0].top, 200);
}

#[test]
fn stitches_edge_split_across_tile_boundary() {
    let (w, h) = (512usize, 128usize);
    let mut bgra = vec![30u8; w * h * 4];
    for y in 40..80 {
        for x in 216..296 {
            let i = (y * w + x) * 4;
            bgra[i] = 46;
            bgra[i + 1] = 46;
            bgra[i + 2] = 46;
            bgra[i + 3] = 255;
        }
    }
    let mut grid = TileGrid::default();
    let rect = crate::capture::CaptureRect { left: 0, top: 0, right: w as i32, bottom: h as i32 };
    let (edges, _) = grid.update(&bgra, w, h, &[rect], true, &[], 1.0, &[]);
    assert!(
        edges.iter().any(|&[l, r, top]| (38..=42).contains(&top) && l <= 220 && r >= 292),
        "expected stitched 80px edge across tile boundary x=256, got {edges:?}"
    );
}

#[test]
fn detects_subtle_1px_dark_border_at_full_resolution() {
    let (w, h) = (256usize, 128usize);
    let mut bgra = vec![30u8; w * h * 4];
    for x in 40..180 {
        let i = (50 * w + x) * 4;
        bgra[i] = 44;
        bgra[i + 1] = 44;
        bgra[i + 2] = 44;
        bgra[i + 3] = 255;
    }
    let mut grid = TileGrid::default();
    let rect = crate::capture::CaptureRect { left: 0, top: 0, right: w as i32, bottom: h as i32 };
    let (edges, _) = grid.update(&bgra, w, h, &[rect], true, &[], 1.0, &[]);
    assert!(
        edges.iter().any(|&[l, r, top]| (49..=51).contains(&top) && l <= 42 && r >= 178),
        "expected 1px dark border detected at 1:1 physical res, got {edges:?}"
    );
}

#[test]
fn clears_stale_edges_after_three_capture_failures() {
    let mut scanner = EdgeScanner::default();
    assert!(scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false).is_empty());
    assert_eq!(scanner.update_mapped(vec![(100, 500, 200)], 1.0, &[], false).len(), 1);
    scanner.capturer.consecutive_failures = 3;
    assert!(scanner.capturer.is_stale());
    scanner.confirm_static_frame();
    assert!(scanner.stable.is_empty());
}

#[test]
fn confirms_first_observation_without_another_desktop_change() {
    let mut scanner = EdgeScanner::default();
    assert!(scanner.update_mapped(vec![(20, 400, 100)], 1.0, &[], false).is_empty());
    scanner.confirm_static_frame();
    assert_eq!(scanner.stable.len(), 1);
    scanner.clear();
    scanner.confirm_static_frame();
    assert!(scanner.stable.is_empty());
}

#[test]
fn mask_cannot_resurrect_a_removed_shelf_after_scroll() {
    let mut scanner = EdgeScanner::default();
    let mask = MaskRect { left: 80, top: 100, right: 180, bottom: 210 };
    for _ in 0..2 {
        scanner.update_mapped(vec![(40, 260, 200), (0, 500, 75)], 1., &[], false);
    }
    assert_eq!(scanner.stable.len(), 2);
    for moved in [false, true, false] {
        scanner.update_mapped(vec![(0, 500, 75)], 1., &[mask], moved);
        scanner.confirm_static_frame();
        assert_eq!(scanner.stable.len(), 1);
        assert_eq!(scanner.stable[0].top, 75);
    }
}

#[test]
fn scrolling_rows_do_not_drag_fixed_rows_with_them() {
    let mut scanner = EdgeScanner::default();
    scanner.update_mapped(vec![(40, 260, 200), (0, 500, 75)], 1., &[], false);
    scanner.confirm_static_frame();
    let id = scanner.stable[1].id;
    for y in 201..210 {
        let stable = scanner.update_mapped(vec![(40, 260, y), (0, 500, 75)], 1., &[], true);
        assert_eq!(stable.len(), 1);
        assert_eq!(stable[0].id, id);
    }
    scanner.confirm_static_frame();
    assert_eq!(scanner.stable.len(), 2);
}

#[test]
fn sticky_support_survives_one_miss_and_drops_on_second() {
    let mut scanner = EdgeScanner::default();
    let probe = PetProbePx {
        left: 100,
        top: 130,
        right: 160,
        bottom: 200,
        support_y: Some(200),
        is_grounded: true,
    };
    scanner.update_mapped_sticky(vec![(40, 260, 200)], 1.0, &[probe], false);
    scanner.update_mapped_sticky(vec![(40, 260, 200)], 1.0, &[probe], false);
    assert_eq!(scanner.stable.len(), 1);
    let id = scanner.stable[0].id;
    scanner.update_mapped_sticky(vec![], 1.0, &[probe], false);
    assert_eq!(scanner.stable.len(), 1);
    assert_eq!(scanner.stable[0].id, id);
    scanner.update_mapped_sticky(vec![], 1.0, &[probe], false);
    assert!(scanner.stable.is_empty());
}

#[test]
fn failure_is_not_confirmation_and_static_desktop_expires_missing_support() {
    let mut scanner = EdgeScanner::default();
    scanner.update_mapped(vec![(20, 250, 200)], 1., &[], false);
    scanner.capturer.consecutive_failures = 1;
    scanner.confirm_static_frame();
    assert!(scanner.stable.is_empty());
    scanner.capturer.consecutive_failures = 0;
    scanner.confirm_static_frame();
    let probe = PetProbePx { left: 100, right: 160, top: 140, bottom: 200,
        support_y: Some(200), is_grounded: true };
    scanner.update_mapped_sticky(vec![], 1., &[probe], false);
    assert_eq!(scanner.stable.len(), 1);
    scanner.confirm_static_frame();
    assert!(scanner.stable.is_empty());
}
