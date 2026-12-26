use super::types::{
    Edge, EdgeDiagnostics, MaskRect, TrackedEdge, WallEdge, INTERVAL, MATCH_OVERLAP_RATIO,
};
use crate::capture::DesktopCapturer;
use crate::detection::universal::{
    combine_tiers, scan_global_fast, scan_pet_roi, scan_walls_fast, DownsampleBuf, PetProbePx,
    RawSpan, RawWall,
};
use std::time::{Duration, Instant};

fn horizontal_overlap_ratio(a_left: i32, a_right: i32, b_left: i32, b_right: i32) -> f64 {
    let inter = (a_right.min(b_right) - a_left.max(b_left)).max(0) as f64;
    let min_len = ((a_right - a_left).min(b_right - b_left)).max(1) as f64;
    inter / min_len
}

#[derive(Default)]
pub struct EdgeScanner {
    last_probes: Vec<PetProbePx>,
    next_scan: Option<Instant>,
    pending_since: Option<Instant>,
    last_global_scan: Option<Instant>,
    next_id: i64,
    pub(super) tracked: Vec<TrackedEdge>,
    bgra: Vec<u8>,
    ds: DownsampleBuf,
    roi_spans: Vec<RawSpan>,
    global_spans: Vec<RawSpan>,
    global_walls: Vec<RawWall>,
    pub(super) stable: Vec<Edge>,
    walls: Vec<WallEdge>,
    pub(super) capturer: DesktopCapturer,
    pub diagnostics: EdgeDiagnostics,
}

impl Drop for EdgeScanner {
    fn drop(&mut self) {
        self.clear();
    }
}

impl EdgeScanner {
    pub fn clear(&mut self) {
        self.last_probes.clear();
        self.bgra.fill(0);
        self.bgra = Vec::new();
        self.ds.clear();
        self.ds = DownsampleBuf::default();
        self.roi_spans.clear();
        self.global_spans.clear();
        self.global_walls.clear();
        self.diagnostics = EdgeDiagnostics::default();
        self.tracked.clear();
        self.stable.clear();
        self.walls.clear();
        self.capturer.clear();
        self.next_scan = None;
        self.pending_since = None;
        self.last_global_scan = None;
    }

    pub fn update_mapped(
        &mut self,
        mapped: Vec<(i32, i32, i32)>,
        scale: f64,
        _phys_masks: &[MaskRect],
        scrolled: bool,
    ) -> &[Edge] {
        self.update_mapped_sticky(mapped, scale, &[], scrolled)
    }

    pub fn update_mapped_sticky(
        &mut self,
        mapped: Vec<(i32, i32, i32)>,
        scale: f64,
        probes: &[PetProbePx],
        scrolled: bool,
    ) -> &[Edge] {
        let top_tol = if scrolled {
            0
        } else {
            (5.0 * scale).round().clamp(3.0, 8.0) as i32
        };
        let mut matched_prev = vec![false; self.tracked.len()];
        let mut next_tracked = Vec::with_capacity(mapped.len() + self.tracked.len());

        for (l, r, top) in mapped {
            let best_idx = self
                .tracked
                .iter()
                .enumerate()
                .filter(|(i, e)| {
                    !matched_prev[*i]
                        && (e.top - top).abs() <= top_tol
                        && horizontal_overlap_ratio(e.left, e.right, l, r) >= MATCH_OVERLAP_RATIO
                })
                .min_by_key(|(_, e)| (e.top - top).abs())
                .map(|(i, _)| i);

            if let Some(idx) = best_idx {
                matched_prev[idx] = true;
                let prev = self.tracked[idx];
                let smooth_top = if (prev.top - top).abs() <= 2 {
                    prev.top
                } else {
                    (prev.top + top) / 2
                };
                next_tracked.push(TrackedEdge {
                    id: prev.id,
                    left: l,
                    right: r,
                    top: smooth_top,
                    hits: prev.hits.saturating_add(1),
                    missed_frames: 0,
                });
            } else {
                self.next_id = self.next_id.wrapping_add(1).max(1);
                next_tracked.push(TrackedEdge {
                    id: self.next_id,
                    left: l,
                    right: r,
                    top,
                    hits: 1,
                    missed_frames: 0,
                });
            }
        }

        if !scrolled {
            for (i, prev) in self.tracked.iter().enumerate() {
                if matched_prev[i] || prev.hits < 2 || prev.missed_frames >= 1 {
                    continue;
                }
                let holds_pet = probes.iter().any(|p| {
                    p.is_grounded
                        && p.support_y
                            .is_some_and(|sy| (sy - prev.top).abs() <= (5.0 * scale).round() as i32)
                        && prev.left <= p.right
                        && prev.right >= p.left
                });
                if holds_pet {
                    next_tracked.push(TrackedEdge {
                        missed_frames: prev.missed_frames.saturating_add(1),
                        ..*prev
                    });
                }
            }
        }

        self.tracked = next_tracked;
        self.publish_stable()
    }

    pub(super) fn confirm_static_frame(&mut self) {
        if self.capturer.is_stale() {
            self.bgra.fill(0);
            self.bgra = Vec::new();
            self.ds.clear();
            self.ds = DownsampleBuf::default();
            self.tracked.clear();
            self.stable.clear();
            self.walls.clear();
            self.global_spans.clear();
            self.global_walls.clear();
            self.last_global_scan = None;
            self.diagnostics.stable_count = 0;
            self.diagnostics.wall_count = 0;
            return;
        }
        if self.capturer.consecutive_failures != 0 { return; }
        if self.tracked.iter().any(|e| e.hits == 1 || e.missed_frames != 0) {
            self.tracked.retain(|e| e.missed_frames == 0);
            for e in &mut self.tracked {
                e.hits = e.hits.max(2);
            }
            self.publish_stable();
            self.diagnostics.stable_count = self.stable.len();
        }
    }

    fn publish_stable(&mut self) -> &[Edge] {
        self.stable.clear();
        for e in &self.tracked {
            if e.hits >= 2 {
                self.stable.push(Edge {
                    id: e.id,
                    left: e.left,
                    right: e.right,
                    top: e.top,
                });
            }
        }
        &self.stable
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        enabled: bool,
        x: i32,
        y: i32,
        w: u32,
        h: u32,
        scale: f64,
        phys_masks: &[MaskRect],
        phys_probes: &[PetProbePx],
        excluded_from_capture: bool,
    ) -> (&[Edge], &[WallEdge]) {
        if !enabled || w < 120 || h < 120 {
            if self.next_scan.is_some() || !self.tracked.is_empty() {
                self.clear();
            }
            return (&[], &[]);
        }
        let now = Instant::now();
        if self.next_scan.is_some_and(|t| now < t) && !self.capturer.pending {
            return (&self.stable, &self.walls);
        }
        self.next_scan = Some(now + INTERVAL);

        let mut static_frame = false;
        let cap = match self.capturer.capture(x, y, w, h, &mut self.bgra) {
            Some(frame) => {
                self.pending_since = None;
                frame
            }
            None if self.capturer.pending => {
                let since = *self.pending_since.get_or_insert(now);
                if now.duration_since(since) > Duration::from_millis(750) {
                    self.clear();
                    self.next_scan = Some(now + INTERVAL);
                } else {
                    self.next_scan = Some(now + Duration::from_millis(8));
                }
                return (&self.stable, &self.walls);
            }
            None => {
                self.pending_since = None;
                self.diagnostics.backend = self.capturer.backend_name().to_string();
                self.confirm_static_frame();
                // An excluded pet can cross a static desktop without a DXGI update.
                if !excluded_from_capture || self.capturer.consecutive_failures != 0
                    || self.last_global_scan.is_none() || self.last_probes == phys_probes {
                    return (&self.stable, &self.walls);
                }
                static_frame = true;
                crate::capture::CaptureOutput {
                    backend: self.capturer.backend_name(), width: w as usize, height: h as usize,
                    dirty_rects: Vec::new(), full_refresh: false, scrolled: false, capture_ms: 0.0,
                }
            }
        };
        let mut local_masks: Vec<MaskRect> = phys_masks
            .iter()
            .map(|m| MaskRect { left: (m.left - x).max(0), top: (m.top - y).max(0), right: (m.right - x).min(cap.width as i32), bottom: (m.bottom - y).min(cap.height as i32) })
            .filter(|m| m.right > m.left && m.bottom > m.top)
            .collect();
        let local_probes: Vec<PetProbePx> = phys_probes
            .iter()
            .map(|p| PetProbePx { left: p.left - x, top: p.top - y, right: p.right - x, bottom: p.bottom - y, support_y: p.support_y.map(|sy| sy - y), is_grounded: p.is_grounded })
            .collect();
        if !excluded_from_capture {
            local_masks.extend(local_probes.iter().map(|p| p.mask(scale)));
        }
        self.last_probes.clear();
        self.last_probes.extend_from_slice(phys_probes);

        let roi_start = Instant::now();
        scan_pet_roi(
            &self.bgra,
            cap.width,
            cap.height,
            &local_probes,
            scale,
            &local_masks,
            &mut self.roi_spans,
        );
        let roi_ms = roi_start.elapsed().as_secs_f32() * 1000.0;

        let should_run_global = cap.full_refresh
            || cap.scrolled
            || !cap.dirty_rects.is_empty()
            || self
                .last_global_scan
                .is_none_or(|t| now.duration_since(t) >= Duration::from_millis(400));
        let detect_start = Instant::now();
        let mut detect_ms = self.diagnostics.detect_ms;
        if !static_frame && should_run_global && self.ds.fill_from_bgra(&self.bgra, cap.width, cap.height) {
            scan_global_fast(&self.ds, &local_masks, scale, &mut self.global_spans);
            scan_walls_fast(&self.ds, scale, &mut self.global_walls);
            self.global_walls.retain(|wall| !local_masks.iter().any(|m| {
                wall.x >= m.left && wall.x <= m.right && wall.top >= m.top && wall.bottom <= m.bottom
            }));
            self.last_global_scan = Some(now);
            detect_ms = detect_start.elapsed().as_secs_f32() * 1000.0;
        }
        let combined = combine_tiers(&self.roi_spans, &self.global_spans, scale);
        let mapped: Vec<(i32, i32, i32)> = combined
            .into_iter()
            .map(|(l, r, top)| (x + l, x + r, y + top))
            .collect();

        self.walls = self
            .global_walls
            .iter()
            .enumerate()
            .map(|(i, wv)| WallEdge {
                id: 2_000_000 + i as i64,
                x: x + wv.x,
                top: y + wv.top,
                bottom: y + wv.bottom,
            })
            .collect();

        self.update_mapped_sticky(mapped, scale, phys_probes, cap.scrolled);
        // Back off on large displays using the cost of the complete capture and scan.
        let budget = (now.elapsed() * 6).clamp(INTERVAL, Duration::from_millis(500));
        self.next_scan = Some(now + budget);
        self.diagnostics = EdgeDiagnostics {
            backend: cap.backend.to_string(), capture_ms: cap.capture_ms, detect_ms, roi_ms,
            roi_count: self.roi_spans.len(), dirty_tiles: cap.dirty_rects.len(),
            raw_candidates: self.global_spans.len() + self.roi_spans.len(),
            stable_count: self.stable.len(), wall_count: self.walls.len(),
            pause_reason: String::new(),
        };
        (&self.stable, &self.walls)
    }
}
