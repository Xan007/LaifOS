use super::{GlobalWall, MAX_EDGES, MAX_WALLS, VERTICAL_NMS_LOGICAL};
use crate::detection::horizontal::HFragment;
use crate::detection::vertical::VFragment;
use crate::visual_edges::MaskRect;

pub(super) fn select_horizontal(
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

    let box_width = (32.0 * scale).round().max(24.0) as usize;
    stitched.retain(|f| {
        let width = f.right.saturating_sub(f.left);
        (width >= min_width && f.strength >= 8) || (width >= box_width && box_sides(f))
    });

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

pub(super) fn estimate_bg_luma_bgra(bgra: &[u8], w: usize, h: usize) -> u8 {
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
