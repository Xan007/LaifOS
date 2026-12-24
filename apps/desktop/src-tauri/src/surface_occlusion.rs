/// Exact 1D interval subtraction for horizontal surface deduplication and occlusion.
pub fn subtract_interval(base: (f64, f64), cut: (f64, f64)) -> Vec<(f64, f64)> {
    let (bl, br) = base;
    let (cl, cr) = cut;
    if cr <= bl || cl >= br {
        return vec![base];
    }
    let mut out = Vec::with_capacity(2);
    if cl > bl {
        out.push((bl, cl));
    }
    if cr < br {
        out.push((cr, br));
    }
    out
}

/// Subtract all overlapping cut intervals from `base`, keeping surviving segments >= `min_len`.
pub fn subtract_intervals(base: (f64, f64), cuts: &[(f64, f64)], min_len: f64) -> Vec<(f64, f64)> {
    let mut spans = vec![base];
    for &cut in cuts {
        if spans.is_empty() {
            break;
        }
        let mut next = Vec::with_capacity(spans.len() + 1);
        for span in spans {
            next.extend(subtract_interval(span, cut));
        }
        spans = next;
    }
    spans.retain(|&(l, r)| r - l >= min_len);
    spans
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_remaining_span_when_uia_overlaps_visual_edge() {
        // Visual edge [100, 900], UIA block [400, 500] at same row.
        let kept = subtract_intervals((100.0, 900.0), &[(400.0, 500.0)], 20.0);
        assert_eq!(kept, vec![(100.0, 400.0), (500.0, 900.0)]);
    }

    #[test]
    fn discards_fully_covered_interval() {
        let kept = subtract_intervals((200.0, 400.0), &[(100.0, 500.0)], 20.0);
        assert!(kept.is_empty());
    }

    #[test]
    fn subtracts_multiple_occluding_windows() {
        let kept = subtract_intervals((0.0, 1000.0), &[(200.0, 350.0), (600.0, 750.0)], 20.0);
        assert_eq!(kept, vec![(0.0, 200.0), (350.0, 600.0), (750.0, 1000.0)]);
    }
}
