use super::super::{AcquireStatus, CaptureOutput, CaptureRect};
use super::DxgiCapturer;
use std::ptr;
use std::time::Instant;
use windows::Win32::Graphics::Direct3D11::{
    ID3D11Texture2D, D3D11_BOX, D3D11_MAPPED_SUBRESOURCE, D3D11_MAP_FLAG_DO_NOT_WAIT,
    D3D11_MAP_READ,
};
use windows::Win32::Graphics::Dxgi::{DXGI_ERROR_WAS_STILL_DRAWING, DXGI_OUTDUPL_MOVE_RECT};

impl DxgiCapturer {
    pub(super) fn collect_dirty_rects(
        &mut self,
        total_metadata_bytes: u32,
    ) -> (Vec<CaptureRect>, bool, bool) {
        let mut dirty_rects = Vec::new();
        let mut scrolled = false;
        let mut full_refresh = false;

        let needed = total_metadata_bytes as usize;
        if self.meta_buf.len() < needed.div_ceil(4) {
            self.meta_buf.resize(needed.div_ceil(4), 0);
        }
        let mut move_bytes = 0u32;
        let move_cap = needed / size_of::<DXGI_OUTDUPL_MOVE_RECT>();
        let move_ptr = self.meta_buf.as_mut_ptr().cast::<DXGI_OUTDUPL_MOVE_RECT>();
        if move_cap > 0
            && unsafe {
                self.duplication
                    .GetFrameMoveRects(
                        (move_cap * size_of::<DXGI_OUTDUPL_MOVE_RECT>()) as u32,
                        move_ptr,
                        &mut move_bytes,
                    )
                    .is_ok()
            }
        {
            let count = move_bytes as usize / size_of::<DXGI_OUTDUPL_MOVE_RECT>();
            if count > 0 {
                scrolled = true;
            }
            let moves = unsafe { std::slice::from_raw_parts(move_ptr, count) };
            for m in moves {
                let source = CaptureRect {
                    left: m.SourcePoint.x - self.region_left,
                    top: m.SourcePoint.y - self.region_top,
                    right: m.SourcePoint.x - self.region_left
                        + (m.DestinationRect.right - m.DestinationRect.left),
                    bottom: m.SourcePoint.y - self.region_top
                        + (m.DestinationRect.bottom - m.DestinationRect.top),
                };
                if let Some(c) = source.clamp(self.width as i32, self.height as i32) {
                    dirty_rects.push(c);
                }
                let dr = CaptureRect {
                    left: m.DestinationRect.left - self.region_left,
                    top: m.DestinationRect.top - self.region_top,
                    right: m.DestinationRect.right - self.region_left,
                    bottom: m.DestinationRect.bottom - self.region_top,
                };
                if let Some(c) = dr.clamp(self.width as i32, self.height as i32) {
                    dirty_rects.push(c);
                }
            }
        } else if move_cap > 0 {
            full_refresh = true;
        }

        let mut dirty_bytes = 0u32;
        let dirty_ptr = self
            .meta_buf
            .as_mut_ptr()
            .cast::<windows::Win32::Foundation::RECT>();
        let dirty_cap = needed / size_of::<windows::Win32::Foundation::RECT>();
        if dirty_cap > 0
            && unsafe {
                self.duplication
                    .GetFrameDirtyRects(
                        (dirty_cap * size_of::<windows::Win32::Foundation::RECT>()) as u32,
                        dirty_ptr,
                        &mut dirty_bytes,
                    )
                    .is_ok()
            }
        {
            let count = dirty_bytes as usize / size_of::<windows::Win32::Foundation::RECT>();
            let rects = unsafe { std::slice::from_raw_parts(dirty_ptr, count) };
            for r in rects {
                let dr = CaptureRect {
                    left: r.left - self.region_left,
                    top: r.top - self.region_top,
                    right: r.right - self.region_left,
                    bottom: r.bottom - self.region_top,
                };
                if let Some(c) = dr.clamp(self.width as i32, self.height as i32) {
                    dirty_rects.push(c);
                }
            }
        } else {
            full_refresh = true;
        }
        (dirty_rects, scrolled, full_refresh)
    }

    pub(super) fn copy_to_staging(
        &self,
        staging: &ID3D11Texture2D,
        src_tex: &ID3D11Texture2D,
        full_refresh: bool,
        dirty_rects: &mut Vec<CaptureRect>,
    ) {
        if full_refresh {
            dirty_rects.clear();
            let src_box = D3D11_BOX {
                left: self.region_left.max(0) as u32,
                top: self.region_top.max(0) as u32,
                front: 0,
                right: (self.region_left.max(0) as u32) + self.width,
                bottom: (self.region_top.max(0) as u32) + self.height,
                back: 1,
            };
            unsafe {
                self.context
                    .CopySubresourceRegion(staging, 0, 0, 0, 0, src_tex, 0, Some(&src_box));
            }
            dirty_rects.push(CaptureRect {
                left: 0,
                top: 0,
                right: self.width as i32,
                bottom: self.height as i32,
            });
        } else {
            for r in dirty_rects.iter() {
                let src_box = D3D11_BOX {
                    left: (self.region_left + r.left).max(0) as u32,
                    top: (self.region_top + r.top).max(0) as u32,
                    front: 0,
                    right: (self.region_left + r.right).max(0) as u32,
                    bottom: (self.region_top + r.bottom).max(0) as u32,
                    back: 1,
                };
                unsafe {
                    self.context.CopySubresourceRegion(
                        staging,
                        0,
                        r.left.max(0) as u32,
                        r.top.max(0) as u32,
                        0,
                        src_tex,
                        0,
                        Some(&src_box),
                    );
                }
            }
        }
    }

    pub(super) fn readback(
        &mut self,
        bgra_out: &mut Vec<u8>,
        start: Instant,
        full_refresh: bool,
        scrolled: bool,
        dirty_rects: Vec<CaptureRect>,
    ) -> AcquireStatus {
        let Some(staging) = self.staging.clone() else {
            return AcquireStatus::Failed;
        };
        let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
        let map_hr = unsafe {
            self.context.Map(
                &staging,
                0,
                D3D11_MAP_READ,
                D3D11_MAP_FLAG_DO_NOT_WAIT.0 as u32,
                Some(&mut mapped),
            )
        };
        if let Err(err) = map_hr {
            if err.code() == DXGI_ERROR_WAS_STILL_DRAWING {
                unsafe {
                    self.context.Flush();
                }
                self.pending = Some((full_refresh, scrolled, dirty_rects));
                return AcquireStatus::Pending;
            }
            return AcquireStatus::Failed;
        }

        let uw = self.width as usize;
        let uh = self.height as usize;
        let bytes = uw * uh * 4;
        if bgra_out.len() != bytes {
            bgra_out.resize(bytes, 0);
        }
        let row_bytes = uw * 4;
        let src_ptr = mapped.pData.cast::<u8>();
        let src_pitch = mapped.RowPitch as usize;

        if full_refresh {
            for y in 0..uh {
                unsafe {
                    ptr::copy_nonoverlapping(
                        src_ptr.add(y * src_pitch),
                        bgra_out.as_mut_ptr().add(y * row_bytes),
                        row_bytes,
                    );
                }
            }
        } else {
            for r in &dirty_rects {
                let x0 = r.left.max(0) as usize;
                let x1 = (r.right.max(0) as usize).min(uw);
                let y0 = r.top.max(0) as usize;
                let y1 = (r.bottom.max(0) as usize).min(uh);
                let span_bytes = x1.saturating_sub(x0) * 4;
                if span_bytes == 0 {
                    continue;
                }
                for y in y0..y1 {
                    unsafe {
                        ptr::copy_nonoverlapping(
                            src_ptr.add(y * src_pitch + x0 * 4),
                            bgra_out.as_mut_ptr().add(y * row_bytes + x0 * 4),
                            span_bytes,
                        );
                    }
                }
            }
        }

        unsafe {
            self.context.Unmap(&staging, 0);
        }
        self.has_first_frame = true;

        let _ = (self.output_left, self.output_top);
        AcquireStatus::Captured(CaptureOutput {
            backend: "DXGI",
            width: uw,
            height: uh,
            dirty_rects,
            full_refresh,
            scrolled,
            capture_ms: start.elapsed().as_secs_f32() * 1000.0,
        })
    }
}
