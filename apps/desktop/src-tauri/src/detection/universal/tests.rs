use super::*;
use crate::visual_edges::MaskRect;
use std::time::Instant;

fn fill_bgra(w: usize, h: usize, rgb: [u8; 3]) -> Vec<u8> {
    let mut buf = vec![0u8; w * h * 4];
    for p in buf.chunks_exact_mut(4) {
        p[0] = rgb[2];
        p[1] = rgb[1];
        p[2] = rgb[0];
        p[3] = 255;
    }
    buf
}

fn set_px(buf: &mut [u8], w: usize, x: usize, y: usize, rgb: [u8; 3]) {
    let i = (y * w + x) * 4;
    buf[i] = rgb[2];
    buf[i + 1] = rgb[1];
    buf[i + 2] = rgb[0];
    buf[i + 3] = 255;
}

#[test]
fn detects_dark_mode_gemini_card_low_contrast() {
    let (w, h) = (640, 320);
    let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
    for y in 120..220 {
        for x in 100..520 {
            set_px(&mut buf, w, x, y, [0x1e, 0x1f, 0x20]);
        }
    }
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut out = Vec::new();
    scan_global_fast(&ds, &[], 1.0, &mut out);
    assert!(
        out.iter().any(|s| (s.top - 120).abs() <= 2 && s.left <= 104 && s.right >= 516),
        "expected Gemini dark card at y=120, got {out:?}"
    );
}

#[test]
fn detects_light_mode_card_low_contrast() {
    let (w, h) = (640, 320);
    let mut buf = fill_bgra(w, h, [0xf1, 0xf3, 0xf4]);
    for y in 100..220 {
        for x in 80..540 {
            set_px(&mut buf, w, x, y, [0xff, 0xff, 0xff]);
        }
    }
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut out = Vec::new();
    scan_global_fast(&ds, &[], 1.0, &mut out);
    assert!(
        out.iter().any(|s| (s.top - 100).abs() <= 2 && s.left <= 84 && s.right >= 536),
        "expected light mode card at y=100, got {out:?}"
    );
}

#[test]
fn detects_isoluminant_blue_card_on_gray_bg() {
    let (w, h) = (640, 320);
    let mut buf = fill_bgra(w, h, [128, 128, 128]);
    let card = [100, 126, 224];
    for y in 100..200 {
        for x in 120..480 {
            set_px(&mut buf, w, x, y, card);
        }
    }
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut out = Vec::new();
    scan_global_fast(&ds, &[], 1.0, &mut out);
    assert!(
        out.iter().any(|s| (s.top - 100).abs() <= 2 && s.left <= 124 && s.right >= 476),
        "expected isoluminant card at y=100, got {out:?}"
    );
}

#[test]
fn detects_1px_outline_input_in_roi_and_global() {
    let (w, h) = (640, 320);
    let bg = [0x13, 0x13, 0x14];
    let border = [0x38, 0x3b, 0x40];
    let mut buf = fill_bgra(w, h, bg);
    for x in 120..500 {
        set_px(&mut buf, w, x, 140, border);
        set_px(&mut buf, w, x, 141, border);
        set_px(&mut buf, w, x, 190, border);
    }
    for y in 140..191 {
        set_px(&mut buf, w, 120, y, border);
        set_px(&mut buf, w, 499, y, border);
    }
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut global = Vec::new();
    scan_global_fast(&ds, &[], 1.0, &mut global);
    assert!(
        global.iter().any(|s| (s.top - 140).abs() <= 2 && s.left <= 124 && s.right >= 496),
        "global failed to detect 1px outline: {global:?}"
    );
    let probe = PetProbePx {
        left: 280,
        top: 80,
        right: 330,
        bottom: 140,
        support_y: Some(140),
        is_grounded: true,
    };
    let mut roi = Vec::new();
    scan_pet_roi(&buf, w, h, &[probe], 1.0, &[probe.mask(1.)], &mut roi);
    assert!(
        roi.iter().any(|s| (s.top - 140).abs() <= 2 && s.left <= 260 && s.right >= 350),
        "ROI 1:1 failed to bridge 1px outline under pet: {roi:?}"
    );
}

#[test]
fn detects_four_side_by_side_image_cards_and_rejects_text() {
    let (w, h) = (1200, 400);
    let mut buf = fill_bgra(w, h, [0x19, 0x1b, 0x1d]);
    for card_idx in 0..4 {
        let x0 = 40 + card_idx * 260;
        let x1 = x0 + 230;
        for y in 80..220 {
            for x in x0..x1 {
                let r = ((x * 13 + y * 7 + card_idx * 47) % 160 + 70) as u8;
                let g = ((x * 5 + y * 11 + card_idx * 31) % 160 + 60) as u8;
                let b = ((x * 17 + y * 3 + card_idx * 61) % 160 + 75) as u8;
                set_px(&mut buf, w, x, y, [r, g, b]);
            }
        }
    }
    for x in (80..900).step_by(6) {
        for dx in 0..2 {
            set_px(&mut buf, w, x + dx, 310, [215, 215, 215]);
            set_px(&mut buf, w, x + dx, 311, [215, 215, 215]);
        }
    }
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut out = Vec::new();
    scan_global_fast(&ds, &[], 1.0, &mut out);
    let cards: Vec<_> = out.iter().filter(|s| (s.top - 80).abs() <= 4).collect();
    assert_eq!(cards.len(), 4, "expected 4 cards, got {out:?}");
    assert!(!out.iter().any(|s| (s.top - 310).abs() <= 4), "text line must not be detected: {out:?}");
}

#[test]
fn foot_lock_roi_bridges_50px_self_occlusion() {
    let (w, h) = (640, 320);
    let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
    for y in 160..240 {
        for x in 120..500 {
            set_px(&mut buf, w, x, y, [0x24, 0x26, 0x28]);
        }
    }
    let probe = PetProbePx {
        left: 285,
        top: 90,
        right: 335,
        bottom: 160,
        support_y: Some(160),
        is_grounded: true,
    };
    let mut roi = Vec::new();
    scan_pet_roi(&buf, w, h, &[probe], 1.0, &[probe.mask(1.)], &mut roi);
    assert!(
        roi.iter().any(|s| (s.top - 160).abs() <= 2 && s.left <= 250 && s.right >= 360),
        "expected bridged shelf across pet body, got {roi:?}"
    );
}

#[test]
fn global_mask_bridges_instead_of_punching_a_hole_and_union_preserves_full_box() {
    let (w, h) = (800, 320);
    let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
    for y in 160..240 {
        for x in 100..700 {
            set_px(&mut buf, w, x, y, [0x24, 0x26, 0x28]);
        }
    }
    let mask = MaskRect { left: 350, top: 90, right: 450, bottom: 180 };
    let mut ds = DownsampleBuf::default();
    assert!(ds.fill_from_bgra(&buf, w, h));
    let mut global = Vec::new();
    scan_global_fast(&ds, &[mask], 1.0, &mut global);
    assert!(
        global.iter().any(|s| (s.top - 160).abs() <= 2 && s.left <= 104 && s.right >= 696),
        "global mask punched a hole instead of bridging: {global:?}"
    );
    let roi = [RawSpan { left: 300, right: 500, top: 160, strength: 18, from_roi: true }];
    let combined = combine_tiers(&roi, &global, 1.0);
    assert!(
        combined.iter().any(|&(l, r, t)| (t - 160).abs() <= 2 && l <= 104 && r >= 696),
        "combine_tiers truncated wide global box: {combined:?}"
    );
}

#[test]
fn benchmark_1080p_global_scan() {
    let (w, h) = (1920, 1080);
    let mut buf = fill_bgra(w, h, [0x13, 0x13, 0x14]);
    for i in 0..8 {
        let y0 = 100 + i * 110;
        for y in y0..(y0 + 70) {
            for x in 180..1740 {
                set_px(&mut buf, w, x, y, [0x1e, 0x1f, 0x20]);
            }
        }
    }
    let mut ds = DownsampleBuf::default();
    let mut out = Vec::new();
    let t0 = Instant::now();
    assert!(ds.fill_from_bgra(&buf, w, h));
    scan_global_fast(&ds, &[], 1.0, &mut out);
    let ms = t0.elapsed().as_secs_f32() * 1000.0;
    eprintln!("1080p universal global scan: {ms:.2} ms ({} edges)", out.len());
    assert!(out.len() >= 8, "expected >= 8 cards detected, got {}", out.len());
    if !cfg!(debug_assertions) {
        assert!(ms <= 6.0, "release scan exceeded 6ms budget: {ms:.2} ms");
    }
}

#[test]
fn a_single_anchor_cannot_create_a_bridge() {
    let (w, h) = (640, 320);
    let mut buf = fill_bgra(w, h, [20; 3]);
    for y in 160..240 {
        for x in 120..277 {
            set_px(&mut buf, w, x, y, [64; 3]);
        }
    }
    let pet = PetProbePx { left: 280, top: 100, right: 340, bottom: 160,
        support_y: Some(160), is_grounded: true };
    let mut roi = Vec::new();
    scan_pet_roi(&buf, w, h, &[pet], 1., &[pet.mask(1.)], &mut roi);
    assert!(roi.iter().any(|s| (s.top - 160).abs() <= 2));
    assert!(roi.iter().all(|s| s.right < 300));
}

#[test]
fn wall_survives_a_two_pixel_horizontal_shift() {
    let mut ds = DownsampleBuf::default();
    for left in [120, 122] {
        let mut pixels = fill_bgra(320, 240, [20; 3]);
        for y in 40..200 {
            for x in left..260 {
                set_px(&mut pixels, 320, x, y, [60; 3]);
            }
        }
        ds.fill_from_bgra(&pixels, 320, 240);
        let mut walls = Vec::new();
        scan_walls_fast(&ds, 1., &mut walls);
        assert!(walls.iter().any(|wall| wall.x == left as i32));
    }
}

#[test]
fn thin_border_survives_both_scanline_parities() {
    let mut ds = DownsampleBuf::default();
    for y in [120, 121] {
        let mut pixels = fill_bgra(480, 240, [20; 3]);
        for x in 60..420 {
            set_px(&mut pixels, 480, x, y, [88; 3]);
        }
        ds.fill_from_bgra(&pixels, 480, 240);
        let mut edges = Vec::new();
        scan_global_fast(&ds, &[], 1., &mut edges);
        assert!(edges.iter().any(|edge| (edge.top - y as i32).abs() <= 2));
    }
}

#[test]
fn a_short_observed_support_beats_unrelated_long_rows_in_a_busy_roi() {
    let mut pixels = fill_bgra(480, 360, [20; 3]);
    for y in (20..300).step_by(9) {
        for x in 80..400 {
            set_px(&mut pixels, 480, x, y, [200; 3]);
        }
    }
    for x in 210..270 {
        set_px(&mut pixels, 480, x, 205, [60; 3]);
    }
    let probe = PetProbePx { left: 210, top: 145, right: 270, bottom: 205,
        support_y: Some(205), is_grounded: true };
    let mut spans = Vec::new();
    scan_pet_roi(&pixels, 480, 360, &[probe], 1., &[], &mut spans);
    assert!(spans.len() <= 24);
    assert!(spans.iter().any(|s| (s.top - 205).abs() <= 2 && s.left <= 240 && s.right >= 240));
}
