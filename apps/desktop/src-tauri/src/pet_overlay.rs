#[cfg(windows)]
use crate::pet_windows as native;
use serde::{Deserialize, Serialize};
use std::{
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
#[derive(Default)]
pub struct Session(pub Mutex<Option<Worker>>);
pub struct Worker {
    stop: mpsc::Sender<()>,
    pub hits: Arc<Mutex<Hits>>,
    options: Arc<Mutex<Options>>,
}
impl Drop for Worker {
    fn drop(&mut self) {
        let _ = self.stop.send(());
    }
}
#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Options {
    auto_pause: bool,
    shelves: bool,
    presence: bool,
    reminder: bool,
}
#[derive(Deserialize)]
pub struct HitRect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Hits {
    rects: Vec<HitRect>,
    pointer_capture_lock: bool,
}
impl Hits {
    fn accepts(&self, (x, y): (f64, f64)) -> bool {
        self.pointer_capture_lock
            || self
                .rects
                .iter()
                .any(|r| x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
    }
}
#[derive(Copy, Clone, PartialEq)]
pub struct Area {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    scale: f64,
}
#[derive(Clone, Copy, Serialize, PartialEq, Debug)]
pub struct Shelf {
    left: f64,
    right: f64,
    top: f64,
}
impl Area {
    fn logical(self, x: i32, y: i32) -> (f64, f64) {
        (
            (x - self.x) as f64 / self.scale,
            (y - self.y) as f64 / self.scale,
        )
    }
    pub fn shelf(self, l: i32, r: i32, t: i32) -> Option<Shelf> {
        let (left, top) = self.logical(l, t);
        let left = left.max(0.);
        let right = self.logical(r, t).0.min(self.w as f64 / self.scale);
        (right - left >= 48. && top >= 48. && top < self.h as f64 / self.scale).then_some(Shelf {
            left,
            right,
            top,
        })
    }
    fn read(pet: &WebviewWindow) -> Option<Self> {
        let monitor = pet
            .current_monitor()
            .ok()
            .flatten()
            .or_else(|| pet.primary_monitor().ok().flatten())?;
        let a = monitor.work_area();
        Some(Self {
            x: a.position.x,
            y: a.position.y,
            w: a.size.width,
            h: a.size.height,
            scale: monitor.scale_factor(),
        })
    }
    fn apply(self, pet: &WebviewWindow) -> tauri::Result<()> {
        pet.set_position(tauri::PhysicalPosition::new(self.x, self.y))?;
        pet.set_size(tauri::PhysicalSize::new(self.w, self.h))
    }
}
pub fn bring(app: &AppHandle) {
    if let Some(pet) = app.get_webview_window("desktop-pet") {
        if let (Some(area), Ok(pos)) = (Area::read(&pet), pet.cursor_position()) {
            let _ = app.emit_to(
                "desktop-pet",
                "pet:bring",
                area.logical(pos.x as i32, pos.y as i32),
            );
        }
    }
}
pub fn start(pet: WebviewWindow, opts: Options) -> Result<(), String> {
    let state = pet.state::<Session>();
    let mut guard = state.0.lock().map_err(|_| "Sesión ocupada")?;
    if let Some(worker) = guard.as_ref() {
        *worker.options.lock().map_err(|_| "Sesión ocupada")? = opts;
        return Ok(());
    }
    let (stop, rx) = mpsc::channel();
    let hits = Arc::new(Mutex::new(Hits::default()));
    let options = Arc::new(Mutex::new(opts));
    let area = Area::read(&pet).ok_or("No hay monitor")?;
    area.apply(&pet)
        .and_then(|_| pet.set_ignore_cursor_events(true))
        .map_err(|_| "No se pudo ajustar la ventana")?;
    *guard = Some(Worker {
        stop,
        hits: hits.clone(),
        options: options.clone(),
    });
    drop(guard);
    std::thread::spawn(move || run(pet, area, rx, hits, options));
    Ok(())
}
#[cfg(windows)]
fn run(
    pet: WebviewWindow,
    mut area: Area,
    rx: mpsc::Receiver<()>,
    hits: Arc<Mutex<Hits>>,
    options: Arc<Mutex<Options>>,
) {
    let Ok(hwnd) = pet.hwnd() else { return };
    let mut ignored = true;
    let mut visible = None;
    let mut shelf = None;
    let mut away = false;
    let mut since = Instant::now();
    let mut check = since;
    let mut input = since;
    let mut ledge = since;
    while matches!(rx.try_recv(), Err(mpsc::TryRecvError::Empty)) {
        let Ok(opts) = options.lock().map(|o| *o) else {
            break;
        };
        let now = Instant::now();
        if now >= check {
            check = now + Duration::from_millis(1500);
            let show = !opts.auto_pause || !native::busy();
            if show {
                if let Some(next) = Area::read(&pet) {
                    if next != area && next.apply(&pet).is_ok() {
                        area = next;
                    }
                }
            }
            if visible != Some(show) {
                if rx.try_recv().is_ok() {
                    break;
                }
                if show {
                    if pet.show().is_err() {
                        break;
                    }
                } else {
                    let _ = pet.hide();
                    if !ignored && pet.set_ignore_cursor_events(true).is_ok() {
                        ignored = true;
                    }
                    if let Ok(mut h) = hits.lock() {
                        *h = Hits::default()
                    }
                }
                let _ = pet.emit_to("desktop-pet", "pet:paused", !show);
                visible = Some(show);
            }
        }
        if visible == Some(true) {
            let capture = hits.lock().is_ok_and(|h| {
                h.pointer_capture_lock
                    || native::cursor().is_some_and(|(x, y)| h.accepts(area.logical(x, y)))
            });
            if ignored == capture && pet.set_ignore_cursor_events(!capture).is_ok() {
                ignored = !capture
            }
            if now >= ledge {
                ledge = now + Duration::from_millis(150);
                let next = if opts.shelves {
                    native::shelf(hwnd.0 as usize, area)
                } else {
                    None
                };
                if next != shelf {
                    let _ = pet.emit_to("desktop-pet", "pet:shelf", next);
                    shelf = next;
                }
            }
            if now >= input {
                input = now + Duration::from_secs(5);
                let idle = if opts.presence || opts.reminder {
                    native::idle().unwrap_or_default()
                } else {
                    0
                };
                if idle >= 300000 || !opts.reminder {
                    since = now
                }
                let asleep = opts.presence && idle >= 300000;
                if asleep != away {
                    away = asleep;
                    let _ = pet.emit_to("desktop-pet", "pet:away", away);
                }
                if since.elapsed() >= Duration::from_secs(3600) {
                    since = now;
                    let _ = pet.emit_to("desktop-pet", "pet:break", ());
                }
            }
        }
        // Only the fullscreen watchdog remains armed until the shell accepts notifications.
        let delay = if visible == Some(true) { 32 } else { 1500 };
        if !matches!(
            rx.recv_timeout(Duration::from_millis(delay)),
            Err(mpsc::RecvTimeoutError::Timeout)
        ) {
            break;
        }
    }
}
#[cfg(not(windows))]
fn run(
    pet: WebviewWindow,
    _: Area,
    _: mpsc::Receiver<()>,
    _: Arc<Mutex<Hits>>,
    _: Arc<Mutex<Options>>,
) {
    let _ = pet.show();
}
#[test]
fn capture_and_dpi() {
    let mut hits = Hits {
        rects: [0., 100.]
            .map(|x| HitRect {
                x,
                y: 10.,
                width: 40.,
                height: 40.,
            })
            .into(),
        pointer_capture_lock: false,
    };
    assert!(hits.accepts((20., 20.)) && hits.accepts((110., 20.)));
    assert!(!hits.accepts((50., 20.)));
    hits.pointer_capture_lock = true;
    assert!(hits.accepts((-900., 800.)));
    hits.pointer_capture_lock = false;
    assert!(!hits.accepts((-900., 800.)));
    for scale in [1., 1.25, 1.5] {
        let a = Area {
            x: -1500,
            y: 40,
            w: 1500,
            h: 900,
            scale,
        };
        let d = (100. * scale) as i32;
        assert_eq!(a.logical(-1500 + d, 40 + d), (100., 100.));
        assert_eq!(
            a.shelf(-1600, -1500 + d, 40 + d),
            Some(Shelf {
                left: 0.,
                right: 100.,
                top: 100.
            })
        );
        assert!(a.shelf(-1600, -500, 41).is_none() && a.shelf(20, 500, 300).is_none());
    }
}
