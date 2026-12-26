use serde::{Deserialize, Serialize};
use std::sync::{mpsc, Arc, Mutex};
use tauri::WebviewWindow;

#[derive(Default)]
pub struct Session(pub Mutex<Option<Worker>>);

pub struct Worker {
    pub(super) stop: mpsc::Sender<()>,
    pub hits: Arc<Mutex<Hits>>,
    pub(super) dom: Arc<Mutex<Vec<Surface>>>,
    pub(super) probes: Arc<Mutex<Vec<PetProbe>>>,
    pub(super) options: Arc<Mutex<Arc<Options>>>,
}

impl Drop for Worker {
    fn drop(&mut self) {
        let _ = self.stop.send(());
    }
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Options {
    pub dom: bool,
    pub blocks: bool,
    pub(super) preset: String,
    pub(super) activity: String,
    pub(super) jumps: bool,
    pub(super) social: bool,
    pub(super) drag: bool,
    pub(super) speech_frequency: String,
    pub(super) reactions: bool,
    pub(super) auto_pause: bool,
    pub shelves: bool,
    #[serde(default)]
    pub visual_edges: bool,
    #[serde(default)]
    pub debug_platforms: bool,
    pub(super) presence: bool,
    pub(super) reminder: bool,
}

#[derive(Deserialize, Clone, Debug, PartialEq, Serialize)]
pub struct Surface {
    pub id: i64,
    pub left: f64,
    pub right: f64,
    pub top: f64,
    pub bottom: f64,
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub axis: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confidence: Option<f32>,
}

#[derive(Deserialize, Clone, Copy, Debug)]
pub struct HitRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct PetProbe {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub support_y: Option<f64>,
    #[serde(default)]
    pub is_grounded: bool,
    #[serde(default)]
    pub bubble: Option<HitRect>,
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Hits {
    pub rects: Vec<HitRect>,
    pub(super) pointer_capture_lock: bool,
}

impl Hits {
    pub(super) fn accepts(&self, (x, y): (f64, f64)) -> bool {
        self.pointer_capture_lock
            || self
                .rects
                .iter()
                .any(|r| x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
    }
}

#[derive(Copy, Clone, PartialEq)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    pub scale: f64,
}

#[derive(Clone, Copy, Serialize, PartialEq, Debug)]
pub struct Shelf {
    pub left: f64,
    pub right: f64,
    pub top: f64,
}

impl Area {
    pub fn logical(self, x: i32, y: i32) -> (f64, f64) {
        (
            (x - self.x) as f64 / self.scale,
            (y - self.y) as f64 / self.scale,
        )
    }
    pub fn shelf(self, l: i32, r: i32, t: i32) -> Option<Shelf> {
        let (left, top) = self.logical(l, t);
        let left = left.max(0.);
        let right = self.logical(r, t).0.min(self.w as f64 / self.scale);
        (right - left >= 20. && top >= 24. && top < self.h as f64 / self.scale).then_some(Shelf {
            left,
            right,
            top,
        })
    }
    pub(super) fn read(pet: &WebviewWindow) -> Option<Self> {
        let monitor = pet
            .current_monitor()
            .ok()
            .flatten()
            .or_else(|| pet.primary_monitor().ok().flatten())?;
        Some(Self::from_monitor(&monitor))
    }
    pub(super) fn from_monitor(monitor: &tauri::Monitor) -> Self {
        let a = monitor.work_area();
        Self {
            x: a.position.x,
            y: a.position.y,
            w: a.size.width,
            h: a.size.height,
            scale: monitor.scale_factor(),
        }
    }
    pub(super) fn apply(self, pet: &WebviewWindow) -> tauri::Result<()> {
        pet.set_position(tauri::PhysicalPosition::new(self.x, self.y))?;
        pet.set_size(tauri::PhysicalSize::new(self.w, self.h))
    }
}
