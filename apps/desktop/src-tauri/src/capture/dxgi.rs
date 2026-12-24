use super::{AcquireStatus, CaptureOutput, CaptureRect};
use std::ptr;
use std::time::Instant;
use windows::core::Interface;
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_UNKNOWN, D3D_FEATURE_LEVEL_11_0};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Texture2D, D3D11_BOX,
    D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAPPED_SUBRESOURCE,
    D3D11_MAP_FLAG_DO_NOT_WAIT, D3D11_MAP_READ, D3D11_SDK_VERSION, D3D11_TEXTURE2D_DESC,
    D3D11_USAGE_STAGING,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIFactory1, IDXGIOutput1, IDXGIOutputDuplication,
    DXGI_ERROR_ACCESS_LOST, DXGI_ERROR_WAIT_TIMEOUT, DXGI_ERROR_WAS_STILL_DRAWING,
    DXGI_OUTDUPL_FRAME_INFO, DXGI_OUTDUPL_MOVE_RECT,
};

pub struct DxgiCapturer {
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    duplication: IDXGIOutputDuplication,
    staging: Option<ID3D11Texture2D>,
    output_left: i32,
    output_top: i32,
    region_left: i32,
    region_top: i32,
    width: u32,
    height: u32,
    has_first_frame: bool,
    meta_buf: Vec<u32>,
    pending: Option<(bool, bool, Vec<CaptureRect>)>,
}

// Created and used strictly on the single EdgeWorker thread.
unsafe impl Send for DxgiCapturer {}

impl DxgiCapturer {
    pub fn new(origin_x: i32, origin_y: i32, w: u32, h: u32) -> Option<Self> {
        if w == 0 || h == 0 {
            return None;
        }
        unsafe {
            let factory: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
            let mut adapter_idx = 0u32;
            while let Ok(adapter) = factory.EnumAdapters1(adapter_idx) {
                adapter_idx += 1;
                let mut output_idx = 0u32;
                while let Ok(output) = adapter.EnumOutputs(output_idx) {
                    output_idx += 1;
                    let Ok(desc) = output.GetDesc() else {
                        continue;
                    };
                    let r = desc.DesktopCoordinates;
                    let cx = origin_x + (w as i32) / 2;
                    let cy = origin_y + (h as i32) / 2;
                    if cx < r.left || cx >= r.right || cy < r.top || cy >= r.bottom {
                        continue;
                    }
                    // Rotated textures have different coordinates. Use GDI for these outputs.
                    if desc.Rotation.0 > 1
                        || origin_x < r.left
                        || origin_y < r.top
                        || origin_x + w as i32 > r.right
                        || origin_y + h as i32 > r.bottom
                    {
                        continue;
                    }
                    let Ok(output1) = output.cast::<IDXGIOutput1>() else {
                        continue;
                    };
                    let mut device: Option<ID3D11Device> = None;
                    let mut context: Option<ID3D11DeviceContext> = None;
                    let levels = [D3D_FEATURE_LEVEL_11_0];
                    if D3D11CreateDevice(
                        &adapter,
                        D3D_DRIVER_TYPE_UNKNOWN,
                        Default::default(),
                        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                        Some(&levels),
                        D3D11_SDK_VERSION,
                        Some(&mut device),
                        None,
                        Some(&mut context),
                    )
                    .is_err()
                    {
                        continue;
                    }
                    let (Some(device), Some(context)) = (device, context) else {
                        continue;
                    };
                    let Ok(duplication) = output1.DuplicateOutput(&device) else {
                        continue;
                    };
                    return Some(Self {
                        device,
                        context,
                        duplication,
                        staging: None,
                        output_left: r.left,
                        output_top: r.top,
                        region_left: origin_x - r.left,
                        region_top: origin_y - r.top,
                        width: w,
                        height: h,
                        has_first_frame: false,
                        meta_buf: Vec::new(),
                        pending: None,
                    });
                }
            }
            None
        }
    }

    fn ensure_staging(&mut self) -> Option<ID3D11Texture2D> {
        if let Some(tex) = &self.staging {
            return Some(tex.clone());
        }
        let desc = D3D11_TEXTURE2D_DESC {
            Width: self.width,
            Height: self.height,
            MipLevels: 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_B8G8R8A8_UNORM,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: D3D11_USAGE_STAGING,
            BindFlags: 0,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            MiscFlags: 0,
        };
        let mut tex: Option<ID3D11Texture2D> = None;
        unsafe {
            self.device
                .CreateTexture2D(&desc, None, Some(&mut tex))
                .ok()?;
        }
        self.staging = tex.clone();
        tex
    }

    pub fn acquire(&mut self, bgra_out: &mut Vec<u8>) -> AcquireStatus {
        let start = Instant::now();
        if let Some((full, moved, regions)) = self.pending.take() {
            return self.readback(bgra_out, start, full, moved, regions);
        }
        let mut frame_info = DXGI_OUTDUPL_FRAME_INFO::default();
        let mut resource = None;

        let hr = unsafe {
            self.duplication
                .AcquireNextFrame(0, &mut frame_info, &mut resource)
        };
        if let Err(err) = hr {
            let code = err.code();
            if code == DXGI_ERROR_WAIT_TIMEOUT {
                return AcquireStatus::NoChange;
            }
            if code == DXGI_ERROR_ACCESS_LOST {
                return AcquireStatus::Lost;
            }
            return AcquireStatus::Failed;
        }

        // Guard to ensure ReleaseFrame is always called on exit paths.
        struct FrameGuard(IDXGIOutputDuplication);
        impl Drop for FrameGuard {
            fn drop(&mut self) {
                unsafe {
                    let _ = self.0.ReleaseFrame();
                }
            }
        }
        let _guard = FrameGuard(self.duplication.clone());

        // Pointer-only update: skip visual work.
        if self.has_first_frame
            && frame_info.AccumulatedFrames == 0
            && frame_info.TotalMetadataBufferSize == 0
        {
            return AcquireStatus::NoChange;
        }

        let Some(res) = resource else {
            return AcquireStatus::NoChange;
        };
        let Ok(src_tex) = res.cast::<ID3D11Texture2D>() else {
            return AcquireStatus::Failed;
        };
        let Some(staging) = self.ensure_staging() else {
            return AcquireStatus::Failed;
        };

        let mut dirty_rects = Vec::new();
        let mut scrolled = false;
        let mut full_refresh = !self.has_first_frame || frame_info.TotalMetadataBufferSize == 0;

        if !full_refresh && frame_info.TotalMetadataBufferSize > 0 {
            let needed = frame_info.TotalMetadataBufferSize as usize;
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
        }

        if !full_refresh && dirty_rects.is_empty() {
            return AcquireStatus::NoChange;
        }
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
                self.context.CopySubresourceRegion(
                    &staging,
                    0,
                    0,
                    0,
                    0,
                    &src_tex,
                    0,
                    Some(&src_box),
                );
            }
            if full_refresh {
                dirty_rects.push(CaptureRect {
                    left: 0,
                    top: 0,
                    right: self.width as i32,
                    bottom: self.height as i32,
                });
            }
        } else {
            for r in &dirty_rects {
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
                        &staging,
                        0,
                        r.left.max(0) as u32,
                        r.top.max(0) as u32,
                        0,
                        &src_tex,
                        0,
                        Some(&src_box),
                    );
                }
            }
        }

        drop(_guard);
        self.readback(bgra_out, start, full_refresh, scrolled, dirty_rects)
    }

    fn readback(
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
                // Do not overwrite the copy or lose its invalidations on the next poll.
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
