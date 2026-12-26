pub mod dxgi;
pub mod gdi;

use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CaptureRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl CaptureRect {
    pub fn clamp(self, w: i32, h: i32) -> Option<Self> {
        let left = self.left.max(0);
        let top = self.top.max(0);
        let right = self.right.min(w);
        let bottom = self.bottom.min(h);
        (right > left && bottom > top).then_some(Self {
            left,
            top,
            right,
            bottom,
        })
    }
}

#[derive(Clone, Debug)]
pub struct CaptureOutput {
    pub backend: &'static str,
    pub width: usize,
    pub height: usize,
    pub dirty_rects: Vec<CaptureRect>,
    pub full_refresh: bool,
    pub scrolled: bool,
    pub capture_ms: f32,
}

pub enum AcquireStatus {
    Pending,
    NoChange,
    Captured(CaptureOutput),
    Lost,
    Failed,
}

pub const TILE_W: usize = 256;
pub const TILE_H: usize = 128;

pub struct DesktopCapturer {
    dxgi: Option<dxgi::DxgiCapturer>,
    gdi: gdi::GdiCapturer,
    region: (i32, i32, u32, u32),
    dxgi_retry_at: Option<Instant>,
    pub consecutive_failures: u8,
    pub pending: bool,
}

impl Default for DesktopCapturer {
    fn default() -> Self {
        Self {
            dxgi: None,
            gdi: gdi::GdiCapturer::default(),
            region: (0, 0, 0, 0),
            dxgi_retry_at: None,
            consecutive_failures: 0,
            pending: false,
        }
    }
}

impl DesktopCapturer {
    pub fn clear(&mut self) {
        self.dxgi = None;
        self.gdi.clear();
        self.region = (0, 0, 0, 0);
        self.pending = false;
        self.dxgi_retry_at = None;
        self.consecutive_failures = 0;
    }

    pub fn is_stale(&self) -> bool {
        self.consecutive_failures >= 3
    }

    pub fn backend_name(&self) -> &'static str {
        if self.dxgi.is_some() {
            "DXGI"
        } else {
            "GDI"
        }
    }

    pub fn capture(
        &mut self,
        origin_x: i32,
        origin_y: i32,
        w: u32,
        h: u32,
        bgra_out: &mut Vec<u8>,
    ) -> Option<CaptureOutput> {
        self.pending = false;
        let next_region = (origin_x, origin_y, w, h);
        if self.region != next_region {
            self.dxgi = None;
            self.gdi.clear();
            self.region = next_region;
            self.dxgi_retry_at = None;
        }

        let now = Instant::now();
        if self.dxgi.is_none() && self.dxgi_retry_at.is_none_or(|t| now >= t) {
            match dxgi::DxgiCapturer::new(origin_x, origin_y, w, h) {
                Some(cap) => {
                    self.gdi.clear();
                    self.dxgi = Some(cap);
                    self.dxgi_retry_at = None;
                }
                None => {
                    self.dxgi_retry_at = Some(now + Duration::from_secs(5));
                }
            }
        }

        if let Some(dxgi) = self.dxgi.as_mut() {
            match dxgi.acquire(bgra_out) {
                AcquireStatus::Pending => {
                    self.pending = true;
                    return None;
                }
                AcquireStatus::Captured(out) => {
                    self.consecutive_failures = 0;
                    return Some(out);
                }
                AcquireStatus::NoChange => {
                    self.consecutive_failures = 0;
                    return None;
                }
                AcquireStatus::Lost => {
                    self.dxgi = None;
                    self.dxgi_retry_at = Some(now + Duration::from_secs(5));
                }
                AcquireStatus::Failed => {
                    self.dxgi = None;
                    self.dxgi_retry_at = Some(now + Duration::from_secs(5));
                }
            }
        }

        match self.gdi.capture(origin_x, origin_y, w, h, bgra_out) {
            AcquireStatus::Captured(out) => {
                self.consecutive_failures = 0;
                Some(out)
            }
            AcquireStatus::NoChange => {
                self.consecutive_failures = 0;
                None
            }
            AcquireStatus::Pending | AcquireStatus::Lost | AcquireStatus::Failed => {
                self.consecutive_failures = self.consecutive_failures.saturating_add(1);
                if self.is_stale() {
                    // Force a complete first frame even when the recovered desktop looks unchanged.
                    self.gdi.clear();
                }
                None
            }
        }
    }
}
