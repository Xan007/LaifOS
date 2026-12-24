use crate::pet_overlay::Surface;

#[derive(Clone, Debug)]
struct TrackedSurface {
    id: i64,
    owner: Option<i64>,
    axis: String,
    kind: String,
    left: f64,
    right: f64,
    top: f64,
    bottom: f64,
}

#[derive(Default)]
pub struct SurfaceScene {
    pub revision: u64,
    next_id: i64,
    tracked: Vec<TrackedSurface>,
}

impl SurfaceScene {
    pub fn update(&mut self, incoming: Vec<Surface>) -> Vec<Surface> {
        let mut matched = vec![false; self.tracked.len()];
        let mut out = Vec::with_capacity(incoming.len());
        let mut next_tracked = Vec::with_capacity(incoming.len());

        let mut ordered = incoming;
        ordered.sort_by(|a, b| {
            let len = |s: &Surface| {
                if s.axis.as_deref() == Some("y") {
                    s.bottom - s.top
                } else {
                    s.right - s.left
                }
            };
            len(b).total_cmp(&len(a))
        });
        for mut s in ordered {
            let axis = s.axis.as_deref().unwrap_or("x");
            let best_idx = self
                .tracked
                .iter()
                .enumerate()
                .filter(|(i, prev)| {
                    if matched[*i] || prev.kind != s.kind || prev.axis != axis {
                        return false;
                    }
                    if s.owner.is_some() && prev.owner.is_some() && s.owner != prev.owner {
                        return false;
                    }
                    if s.kind == "window" && axis == "x" && s.owner.is_some() {
                        return true;
                    }
                    let tolerance = if s.kind == "visual_edge" { 2.0 } else { 24.0 };
                    if axis == "y" {
                        (prev.left - s.left).abs() <= tolerance
                            && overlap_len(prev.top, prev.bottom, s.top, s.bottom) > 0.0
                    } else {
                        (prev.top - s.top).abs() <= tolerance
                            && overlap_len(prev.left, prev.right, s.left, s.right) > 0.0
                    }
                })
                .max_by(|(_, a), (_, b)| {
                    let oa = if axis == "y" {
                        overlap_len(a.top, a.bottom, s.top, s.bottom)
                    } else {
                        overlap_len(a.left, a.right, s.left, s.right)
                    };
                    let ob = if axis == "y" {
                        overlap_len(b.top, b.bottom, s.top, s.bottom)
                    } else {
                        overlap_len(b.left, b.right, s.left, s.right)
                    };
                    let distance = |p: &TrackedSurface| {
                        if axis == "y" {
                            (s.left - p.left).abs()
                        } else {
                            (s.top - p.top).abs()
                        }
                    };
                    distance(b)
                        .total_cmp(&distance(a))
                        .then_with(|| oa.total_cmp(&ob))
                })
                .map(|(i, _)| i);

            let stable_id = if let Some(idx) = best_idx {
                matched[idx] = true;
                self.tracked[idx].id
            } else {
                self.next_id = self.next_id.wrapping_add(1).max(1);
                self.next_id
            };

            s.id = stable_id;
            next_tracked.push(TrackedSurface {
                id: stable_id,
                owner: s.owner,
                axis: axis.to_string(),
                kind: s.kind.clone(),
                left: s.left,
                right: s.right,
                top: s.top,
                bottom: s.bottom,
            });
            out.push(s);
        }

        out.sort_by(|a, b| a.top.total_cmp(&b.top));
        self.tracked = next_tracked;
        self.revision = self.revision.wrapping_add(1);
        out
    }
}

fn overlap_len(al: f64, ar: f64, bl: f64, br: f64) -> f64 {
    (ar.min(br) - al.max(bl)).max(0.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shelf(id: i64, owner: i64, left: f64, right: f64, top: f64) -> Surface {
        Surface {
            id,
            left,
            right,
            top,
            bottom: top,
            kind: "window".into(),
            owner: Some(owner),
            axis: Some("x".into()),
            role: Some("floor".into()),
            confidence: Some(1.0),
        }
    }

    #[test]
    fn preserves_stable_id_across_small_move_and_split() {
        let mut scene = SurfaceScene::default();
        let f1 = scene.update(vec![shelf(0, 100, 100.0, 900.0, 200.0)]);
        let id = f1[0].id;
        let f2 = scene.update(vec![shelf(0, 100, 115.0, 915.0, 210.0)]);
        assert_eq!(f2[0].id, id);
        // Split by occlusion: largest surviving fragment keeps the original stable ID.
        let f3 = scene.update(vec![
            shelf(0, 100, 115.0, 300.0, 210.0),
            shelf(0, 100, 400.0, 915.0, 210.0),
        ]);
        assert_eq!(f3.iter().find(|s| s.id == id).unwrap().left, 400.0);
    }
}
