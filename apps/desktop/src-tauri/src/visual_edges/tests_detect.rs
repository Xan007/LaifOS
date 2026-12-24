use super::rgb_detect::{detect_edges_luma, detect_edges_rgb, map_buffer_to_physical};
use super::rgb_helpers::rgb_to_luma;
use super::types::{MaskRect, DOWNSCALE, MIN_LOGICAL_WIDTH_A};
use crate::pet_overlay::Area;

fn make_luma(rgb: &[[u8; 3]]) -> Vec<u8> {
    rgb.iter().map(|&[r, g, b]| rgb_to_luma(r, g, b)).collect()
}

#[test]
fn detects_four_side_by_side_image_cards_roblox_style() {
    let (w, h) = (600usize, 200usize);
    let bg = [0x19, 0x1b, 0x1d];
    let mut rgb = vec![bg; w * h];
    for card_idx in 0..4 {
        let x0 = 20 + card_idx * 128;
        let x1 = x0 + 120;
        for y in 50..120 {
            for x in x0..x1 {
                let r = ((x * 13 + y * 7 + card_idx * 47) % 160 + 70) as u8;
                let g = ((x * 5 + y * 11 + card_idx * 31) % 160 + 60) as u8;
                let b = ((x * 17 + y * 3 + card_idx * 61) % 160 + 75) as u8;
                rgb[y * w + x] = [r, g, b];
            }
        }
    }
    let luma = make_luma(&rgb);
    let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
    let top_row: Vec<_> = edges.iter().copied().filter(|&[_, _, top]| (48..=52).contains(&top)).collect();
    assert_eq!(top_row.len(), 4, "expected 4 separate card top edges, got {top_row:?} (all={edges:?})");
}

#[test]
fn detects_subtle_dark_card_chat_profile_a1() {
    let (w, h) = (240usize, 120usize);
    let bg = [0x19, 0x1b, 0x1d];
    let chat_box = [0x26, 0x28, 0x2b];
    let mut rgb = vec![bg; w * h];
    for y in 80..112 {
        for x in 120..230 {
            rgb[y * w + x] = chat_box;
        }
    }
    let luma = make_luma(&rgb);
    let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
    assert!(
        edges.iter().any(|&[l, r, top]| (78..=82).contains(&top) && l <= 122 && r >= 228),
        "expected subtle dark Chat card detected, got {edges:?}"
    );
}

#[test]
fn detects_thin_1px_bordered_search_input_profile_a2() {
    let (w, h) = (240usize, 100usize);
    let bg = [0x19, 0x1b, 0x1d];
    let border = [0x38, 0x3b, 0x40];
    let mut rgb = vec![bg; w * h];
    for x in 40..180 {
        rgb[30 * w + x] = border;
    }
    let luma = make_luma(&rgb);
    let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
    assert!(
        edges.iter().any(|&[l, r, top]| (29..=31).contains(&top) && l <= 42 && r >= 178),
        "expected 1px bordered Search input detected, got {edges:?}"
    );
}

#[test]
fn rejects_dark_mode_text_paragraphs_and_headings() {
    let (w, h) = (320usize, 160usize);
    let bg = [0x19, 0x1b, 0x1d];
    let text = [0xe8, 0xe8, 0xe8];
    let mut rgb = vec![bg; w * h];
    for line in 0..4 {
        let y0 = 20 + line * 18;
        let height = if line == 0 { 8 } else { 5 };
        for y in y0..(y0 + height) {
            for x in 24..280 {
                if (x % 18) < 14 && (x % 3) != 0 {
                    rgb[y * w + x] = text;
                }
            }
        }
    }
    let luma = make_luma(&rgb);
    let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
    assert!(edges.is_empty(), "expected 0 edges on text headings and paragraphs, got {edges:?}");
}

#[test]
fn preserves_vertical_coverage_across_top_bar_and_two_card_rows() {
    let (w, h) = (640usize, 360usize);
    let bg = [0x19, 0x1b, 0x1d];
    let bar = [0x2b, 0x2d, 0x31];
    let mut rgb = vec![bg; w * h];
    for y in 20..36 {
        for x in 4..636 {
            rgb[y * w + x] = bar;
        }
    }
    for (row_idx, y0) in [90usize, 230].into_iter().enumerate() {
        for card_idx in 0..4 {
            let x0 = 24 + card_idx * 150;
            let x1 = x0 + 130;
            for y in y0..(y0 + 80) {
                for x in x0..x1 {
                    rgb[y * w + x] = [
                        ((x * 11 + y * 5 + row_idx * 37 + card_idx * 29) % 150 + 80) as u8,
                        ((x * 7 + y * 13 + card_idx * 41) % 150 + 70) as u8,
                        ((x * 3 + y * 17 + row_idx * 53) % 150 + 90) as u8,
                    ];
                }
            }
        }
    }
    let luma = make_luma(&rgb);
    let edges = detect_edges_rgb(&rgb, &luma, w, h, 32, &[], 1.0, &[]);
    let row1 = edges.iter().filter(|&&[_, _, top]| (88..=92).contains(&top)).count();
    let row2 = edges.iter().filter(|&&[_, _, top]| (228..=232).contains(&top)).count();
    assert_eq!(row1, 4, "expected all 4 cards in row 1, got {edges:?}");
    assert_eq!(row2, 4, "expected all 4 cards in row 2, got {edges:?}");
}

#[test]
fn vertical_nms_prevents_stacked_lines() {
    let (w, h) = (240usize, 120usize);
    let mut img = vec![20u8; w * h];
    for x in 20..220 {
        img[30 * w + x] = 60;
        img[31 * w + x] = 60;
        img[38 * w + x] = 90;
    }
    for y in 32..85 {
        for x in 20..220 {
            if y != 38 {
                img[y * w + x] = 45;
            }
        }
    }
    let edges = detect_edges_luma(&img, w, h, 32);
    assert_eq!(edges.len(), 1, "expected exactly 1 platform after Vertical NMS, got {edges:?}");
    assert!((28..=32).contains(&edges[0][2]));
}

#[test]
fn rejects_smooth_vertical_gradient() {
    let (w, h) = (200usize, 100usize);
    let mut img = vec![0u8; w * h];
    for y in 0..h {
        let v = (10 + (y * 8).min(240)) as u8;
        for x in 0..w {
            img[y * w + x] = v;
        }
    }
    let edges = detect_edges_luma(&img, w, h, 32);
    assert!(edges.is_empty(), "expected 0 edges on gradient, got {edges:?}");
}

#[test]
fn maps_physical_card_to_exact_logical_dpi() {
    for scale in [1.25, 1.5] {
        let (phys_w, phys_h) = (1920u32, 1080u32);
        let sw = (phys_w as i32 / DOWNSCALE) as usize;
        let sh = (phys_h as i32 / DOWNSCALE) as usize;
        let mut img = vec![20u8; sw * sh];
        for y in 300..450 {
            for x in 200..600 {
                img[y * sw + x] = 60;
            }
        }
        let min_width = ((MIN_LOGICAL_WIDTH_A * scale) / DOWNSCALE as f64).round() as usize;
        let rgb: Vec<[u8; 3]> = img.iter().map(|&v| [v, v, v]).collect();
        let raw = detect_edges_rgb(&rgb, &img, sw, sh, min_width, &[], scale, &[]);
        assert!(!raw.is_empty(), "expected card edge at scale={scale}");
        let (pl, pr, pt) = map_buffer_to_physical(0, 0, phys_w, phys_h, sw, sh, raw[0]);
        let area = Area { x: 0, y: 0, w: phys_w, h: phys_h, scale };
        let shelf = area.shelf(pl, pr, pt).expect("valid shelf");
        let (exp_left, exp_right, exp_top) = (400.0 / scale, 1200.0 / scale, 600.0 / scale);
        assert!(
            (shelf.left - exp_left).abs() <= 2.0
                && (shelf.right - exp_right).abs() <= 2.0
                && (shelf.top - exp_top).abs() <= 2.0,
            "scale={scale}: expected ({exp_left}..{exp_right}, {exp_top}), got {shelf:?}"
        );
    }
}

#[test]
fn masking_pet_rect_preserves_shelf_under_feet() {
    let (w, h) = (240usize, 100usize);
    let mut img = vec![30u8; w * h];
    for y in 40..80 {
        for x in 10..230 {
            img[y * w + x] = 75;
        }
    }
    let rgb: Vec<[u8; 3]> = img.iter().map(|&v| [v, v, v]).collect();
    let mask = MaskRect { left: 105, top: 20, right: 135, bottom: 43 };
    let edges = detect_edges_rgb(&rgb, &img, w, h, 32, &[mask], 1.0, &[(120, 30)]);
    assert!(
        edges.iter().any(|&[l, r, top]| (38..=42).contains(&top) && l <= 12 && r >= 228),
        "expected shelf bridged across pet mask, got {edges:?}"
    );
}
