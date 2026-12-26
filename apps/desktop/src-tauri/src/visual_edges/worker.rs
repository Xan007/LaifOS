use super::scanner::EdgeScanner;
use super::types::{Edge, EdgeDiagnostics, MaskRect, WallEdge, INTERVAL};
use crate::detection::universal::PetProbePx;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;

#[derive(Clone)]
struct EdgeRequest {
    epoch: u64,
    enabled: bool,
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    scale: f64,
    masks: Vec<MaskRect>,
    probes: Vec<PetProbePx>,
    excluded_from_capture: bool,
}

pub struct EdgeWorkerResult {
    pub edges: Vec<Edge>,
    pub walls: Vec<WallEdge>,
    pub diagnostics: EdgeDiagnostics,
}

pub struct EdgeWorker {
    req: Arc<(Mutex<EdgeRequest>, Condvar)>,
    result: Arc<Mutex<EdgeWorkerResult>>,
    changed: Arc<std::sync::atomic::AtomicBool>,
    stop: Arc<std::sync::atomic::AtomicBool>,
}

impl Default for EdgeWorker {
    fn default() -> Self {
        let req = Arc::new((
            Mutex::new(EdgeRequest {
                epoch: 0,
                enabled: false,
                x: 0,
                y: 0,
                w: 0,
                h: 0,
                scale: 1.0,
                masks: Vec::new(),
                probes: Vec::new(),
                excluded_from_capture: false,
            }),
            Condvar::new(),
        ));
        let result = Arc::new(Mutex::new(EdgeWorkerResult {
            edges: Vec::new(),
            walls: Vec::new(),
            diagnostics: EdgeDiagnostics::default(),
        }));
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let req_bg = req.clone();
        let res_bg = result.clone();
        let stop_bg = stop.clone();
        let changed = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let changed_bg = changed.clone();
        thread::spawn(move || {
            let mut scanner = EdgeScanner::default();
            let mut epoch = 0;
            while !stop_bg.load(std::sync::atomic::Ordering::Relaxed) {
                let (lock, cvar) = &*req_bg;
                let current = {
                    let guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => break,
                    };
                    if !guard.enabled {
                        let (g, _) = cvar
                            .wait_timeout(guard, Duration::from_millis(500))
                            .unwrap_or_else(|e| e.into_inner());
                        g.clone()
                    } else {
                        let (g, _) = cvar
                            .wait_timeout(
                                guard,
                                if scanner.capturer.pending {
                                    Duration::from_millis(8)
                                } else {
                                    INTERVAL
                                },
                            )
                            .unwrap_or_else(|e| e.into_inner());
                        g.clone()
                    }
                };
                if stop_bg.load(std::sync::atomic::Ordering::Relaxed) {
                    break;
                }
                if epoch != current.epoch {
                    scanner.clear();
                    epoch = current.epoch;
                }
                let (next_e, next_w) = scanner.update(
                    current.enabled,
                    current.x,
                    current.y,
                    current.w,
                    current.h,
                    current.scale,
                    &current.masks,
                    &current.probes,
                    current.excluded_from_capture,
                );
                let Ok(latest) = lock.lock() else { break };
                if latest.epoch != epoch {
                    continue;
                }
                if let Ok(mut out) = res_bg.lock() {
                    if out.edges != next_e || out.walls != next_w {
                        out.edges.clear();
                        out.edges.extend_from_slice(next_e);
                        out.walls.clear();
                        out.walls.extend_from_slice(next_w);
                        changed_bg.store(true, std::sync::atomic::Ordering::Release);
                    }
                    out.diagnostics = scanner.diagnostics.clone();
                }
            }
            scanner.clear();
        });
        Self { req, result, stop, changed }
    }
}

impl Drop for EdgeWorker {
    fn drop(&mut self) {
        self.stop.store(true, std::sync::atomic::Ordering::Relaxed);
        self.req.1.notify_all();
    }
}

impl EdgeWorker {
    pub fn clear(&self) {
        if let Ok(mut r) = self.req.0.lock() {
            if r.enabled {
                r.epoch = r.epoch.wrapping_add(1);
            }
            r.enabled = false;
            r.masks.clear();
            self.req.1.notify_one();
        }
        if let Ok(mut out) = self.result.lock() {
            out.edges.clear();
            out.walls.clear();
        }
    }

    pub fn take_changed(&self) -> bool {
        self.changed.swap(false, std::sync::atomic::Ordering::AcqRel)
    }

    pub fn wake(&self) {
        self.req.1.notify_one();
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &self,
        enabled: bool,
        x: i32,
        y: i32,
        w: u32,
        h: u32,
        scale: f64,
        masks: Vec<MaskRect>,
        probes: Vec<PetProbePx>,
        excluded_from_capture: bool,
    ) -> (Vec<Edge>, Vec<WallEdge>, EdgeDiagnostics) {
        let mut wake = false;
        if let Ok(mut r) = self.req.0.lock() {
            wake = r.enabled != enabled
                || r.excluded_from_capture != excluded_from_capture
                || r.w != w
                || r.h != h
                || r.x != x
                || r.y != y
                || r.scale != scale;
            if wake {
                r.epoch = r.epoch.wrapping_add(1);
                if let Ok(mut out) = self.result.lock() {
                    out.edges.clear();
                    out.walls.clear();
                    out.diagnostics = EdgeDiagnostics::default();
                }
            }
            *r = EdgeRequest {
                epoch: r.epoch,
                enabled,
                x,
                y,
                w,
                h,
                scale,
                masks,
                probes,
                excluded_from_capture,
            };
        }
        if wake {
            self.req.1.notify_one();
        }
        if !enabled {
            if let Ok(mut out) = self.result.lock() {
                out.edges.clear();
                out.walls.clear();
            }
            return (Vec::new(), Vec::new(), EdgeDiagnostics::default());
        }
        self.result
            .lock()
            .map(|g| (g.edges.clone(), g.walls.clone(), g.diagnostics.clone()))
            .unwrap_or_default()
    }
}
