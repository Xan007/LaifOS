use super::{AcquireStatus, CaptureOutput, CaptureRect, TILE_H, TILE_W};
use std::ptr;
use std::time::Instant;
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GdiFlush, GetDC,
    ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP, HDC,
    SRCCOPY,
};

const SCROLL_CHANGE_RATIO: f64 = 0.10;

pub struct GdiCapturer {
    mem_dc: HDC,
    bitmap: HBITMAP,
    bits: *mut u8,
    width: usize,
    height: usize,
    tiles_x: usize,
    tiles_y: usize,
    has_prev: bool,
}

// GDI handles are owned exclusively by the single scanner worker thread.
unsafe impl Send for GdiCapturer {}

impl Default for GdiCapturer {
    fn default() -> Self {
        Self {
            mem_dc: ptr::null_mut(),
            bitmap: ptr::null_mut(),
            bits: ptr::null_mut(),
            width: 0,
            height: 0,
            tiles_x: 0,
            tiles_y: 0,
            has_prev: false,
        }
    }
}

impl Drop for GdiCapturer {
    fn drop(&mut self) {
        self.clear();
    }
}

impl GdiCapturer {
    pub fn clear(&mut self) {
        unsafe {
            if !self.bitmap.is_null() {
                DeleteObject(self.bitmap);
                self.bitmap = ptr::null_mut();
            }
            if !self.mem_dc.is_null() {
                DeleteDC(self.mem_dc);
                self.mem_dc = ptr::null_mut();
            }
        }
        self.bits = ptr::null_mut();
        self.width = 0;
        self.height = 0;
        self.tiles_x = 0;
        self.tiles_y = 0;
        self.has_prev = false;
    }

    fn ensure_surface(&mut self, screen: HDC, w: usize, h: usize) -> bool {
        if self.width == w && self.height == h && !self.mem_dc.is_null() && !self.bitmap.is_null() {
            return true;
        }
        self.clear();
        unsafe {
            let mem_dc = CreateCompatibleDC(screen);
            if mem_dc.is_null() {
                return false;
            }
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: w as i32,
                    biHeight: -(h as i32), // top-down DIB
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits_ptr: *mut std::ffi::c_void = ptr::null_mut();
            let bitmap = CreateDIBSection(
                mem_dc,
                &info,
                DIB_RGB_COLORS,
                &mut bits_ptr,
                ptr::null_mut(),
                0,
            );
            if bitmap.is_null() || bits_ptr.is_null() {
                if !bitmap.is_null() {
                    DeleteObject(bitmap);
                }
                DeleteDC(mem_dc);
                return false;
            }
            self.mem_dc = mem_dc;
            self.bitmap = bitmap;
            self.bits = bits_ptr.cast();
            self.width = w;
            self.height = h;
            self.tiles_x = w.div_ceil(TILE_W);
            self.tiles_y = h.div_ceil(TILE_H);
            self.has_prev = false;
            true
        }
    }

    pub fn capture(
        &mut self,
        origin_x: i32,
        origin_y: i32,
        w: u32,
        h: u32,
        bgra_out: &mut Vec<u8>,
    ) -> AcquireStatus {
        let start = Instant::now();
        let uw = w as usize;
        let uh = h as usize;
        if uw == 0 || uh == 0 {
            return AcquireStatus::Failed;
        }
        let ok = unsafe {
            let screen = GetDC(ptr::null_mut());
            if screen.is_null() {
                return AcquireStatus::Failed;
            }
            let ready = self.ensure_surface(screen, uw, uh);
            let blt_ok = if ready {
                let old = SelectObject(self.mem_dc, self.bitmap);
                let res = BitBlt(
                    self.mem_dc,
                    0,
                    0,
                    uw as i32,
                    uh as i32,
                    screen,
                    origin_x,
                    origin_y,
                    SRCCOPY,
                );
                // Always restore the previous object before flushing/reading DIB memory.
                SelectObject(self.mem_dc, old);
                if res != 0 {
                    GdiFlush() != 0
                } else {
                    false
                }
            } else {
                false
            };
            ReleaseDC(ptr::null_mut(), screen);
            blt_ok
        };
        if !ok {
            return AcquireStatus::Failed;
        }

        let bytes = uw * uh * 4;
        if bgra_out.len() != bytes {
            bgra_out.resize(bytes, 0);
        }
        // The top-down 32-bit DIB is tightly packed and GdiFlush completed above.
        let pixels = unsafe { std::slice::from_raw_parts(self.bits, bytes) };

        let mut dirty_rects = Vec::new();
        let mut changed_tiles = 0usize;
        let total_tiles = self.tiles_x * self.tiles_y;

        for ty in 0..self.tiles_y {
            let y0 = ty * TILE_H;
            let y1 = (y0 + TILE_H).min(uh);
            for tx in 0..self.tiles_x {
                let x0 = tx * TILE_W;
                let x1 = (x0 + TILE_W).min(uw);
                if copy_changed_tile(pixels, bgra_out, uw, x0..x1, y0..y1, !self.has_prev) {
                    changed_tiles += 1;
                    dirty_rects.push(CaptureRect {
                        left: x0 as i32,
                        top: y0 as i32,
                        right: x1 as i32,
                        bottom: y1 as i32,
                    });
                }
            }
        }

        let full_refresh = !self.has_prev;
        self.has_prev = true;

        if !full_refresh && dirty_rects.is_empty() {
            return AcquireStatus::NoChange;
        }

        let scrolled = !full_refresh
            && total_tiles > 0
            && (changed_tiles as f64) / (total_tiles as f64) >= SCROLL_CHANGE_RATIO * 2.5;

        AcquireStatus::Captured(CaptureOutput {
            backend: "GDI",
            width: uw,
            height: uh,
            dirty_rects,
            full_refresh,
            scrolled,
            capture_ms: start.elapsed().as_secs_f32() * 1000.0,
        })
    }
}

fn copy_changed_tile(
    src: &[u8],
    dst: &mut [u8],
    width: usize,
    xs: std::ops::Range<usize>,
    ys: std::ops::Range<usize>,
    first: bool,
) -> bool {
    let mut changed = first;
    for y in ys {
        let range = (y * width + xs.start) * 4..(y * width + xs.end) * 4;
        if first || src[range.clone()] != dst[range.clone()] {
            dst[range.clone()].copy_from_slice(&src[range]);
            changed = true;
        }
    }
    changed
}

#[test]
fn detects_unsampled_pixel_without_refreshing_static_tiles() {
    let mut src = [0; 1024];
    let mut dst = src;
    src[(16 * 7 + 3) * 4] = 42;
    assert!(copy_changed_tile(&src, &mut dst, 16, 0..16, 0..16, false));
    assert!(!copy_changed_tile(&src, &mut dst, 16, 0..16, 0..16, false));
}
