mod readback;

use super::{AcquireStatus, CaptureRect};
use std::time::Instant;
use windows::core::Interface;
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_UNKNOWN, D3D_FEATURE_LEVEL_11_0};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Texture2D,
    D3D11_CPU_ACCESS_READ, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
    D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIFactory1, IDXGIOutput1, IDXGIOutputDuplication,
    DXGI_ERROR_ACCESS_LOST, DXGI_ERROR_WAIT_TIMEOUT, DXGI_OUTDUPL_FRAME_INFO,
};

pub struct DxgiCapturer {
    device: ID3D11Device,
    pub(super) context: ID3D11DeviceContext,
    pub(super) duplication: IDXGIOutputDuplication,
    pub(super) staging: Option<ID3D11Texture2D>,
    pub(super) output_left: i32,
    pub(super) output_top: i32,
    pub(super) region_left: i32,
    pub(super) region_top: i32,
    pub(super) width: u32,
    pub(super) height: u32,
    pub(super) has_first_frame: bool,
    pub(super) meta_buf: Vec<u32>,
    pub(super) pending: Option<(bool, bool, Vec<CaptureRect>)>,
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
            SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
            Usage: D3D11_USAGE_STAGING,
            BindFlags: 0,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            MiscFlags: 0,
        };
        let mut tex: Option<ID3D11Texture2D> = None;
        unsafe {
            self.device.CreateTexture2D(&desc, None, Some(&mut tex)).ok()?;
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

        struct FrameGuard(IDXGIOutputDuplication);
        impl Drop for FrameGuard {
            fn drop(&mut self) {
                unsafe {
                    let _ = self.0.ReleaseFrame();
                }
            }
        }
        let _guard = FrameGuard(self.duplication.clone());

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
            let (rects, scr, full) = self.collect_dirty_rects(frame_info.TotalMetadataBufferSize);
            dirty_rects = rects;
            scrolled = scr;
            if full {
                full_refresh = true;
            }
        }

        if !full_refresh && dirty_rects.is_empty() {
            return AcquireStatus::NoChange;
        }
        self.copy_to_staging(&staging, &src_tex, full_refresh, &mut dirty_rects);

        drop(_guard);
        self.readback(bgra_out, start, full_refresh, scrolled, dirty_rects)
    }
}
