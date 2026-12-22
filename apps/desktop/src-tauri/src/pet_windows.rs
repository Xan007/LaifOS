use super::pet_overlay::{Area, Options, Surface};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT},
    Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONULL},
    System::SystemInformation::GetTickCount,
    UI::{
        Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
        Shell::*,
        WindowsAndMessaging::*,
    },
};
pub fn busy() -> bool {
    let mut state = 0;
    unsafe {
        if SHQueryUserNotificationState(&mut state) >= 0 && paused(state) {
            return true;
        }
        let h = GetForegroundWindow();
        if h.is_null() || h == GetShellWindow() || IsIconic(h) != 0 {
            return false;
        }
        let mut class = [0; 128];
        let n = GetClassNameW(h, class.as_mut_ptr(), 128);
        if matches!(
            String::from_utf16_lossy(&class[..n as usize]).as_str(),
            "WorkerW" | "Progman"
        ) {
            return false;
        }
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let mut rect = RECT::default();
        if GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONULL), &mut info) == 0
            || GetWindowRect(h, &mut rect) == 0
        {
            return false;
        }
        let m = info.rcMonitor;
        rect.left == m.left && rect.right == m.right && rect.top == m.top && rect.bottom == m.bottom
    }
}
fn paused(state: i32) -> bool {
    matches!(state, QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE)
}
pub fn idle() -> Option<u32> {
    let mut input = LASTINPUTINFO {
        cbSize: size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    unsafe {
        (GetLastInputInfo(&mut input) != 0).then(|| GetTickCount().wrapping_sub(input.dwTime))
    }
}
pub fn cursor() -> Option<(i32, i32)> {
    let mut pt = POINT::default();
    unsafe { (GetCursorPos(&mut pt) != 0).then_some((pt.x, pt.y)) }
}
#[test]
fn notification_states() {
    assert!(paused(QUNS_RUNNING_D3D_FULL_SCREEN) && paused(QUNS_PRESENTATION_MODE));
    assert!(!paused(QUNS_BUSY) && !paused(QUNS_ACCEPTS_NOTIFICATIONS));
}

use crate::uia_surfaces::Scanner;
use std::sync::Mutex;
use tauri::{Manager, WebviewWindow};
type Frame = (usize, RECT);
struct Stack {
    own: usize,
    frames: Vec<Frame>,
}
unsafe extern "system" fn collect(h: HWND, data: isize) -> i32 {
    let stack = &mut *(data as *mut Stack);
    if h as usize == stack.own
        || h == GetShellWindow()
        || IsIconic(h) != 0
        || IsWindowVisible(h) == 0
        || GetWindowLongW(h, GWL_EXSTYLE) as u32 & WS_EX_TRANSPARENT != 0
    {
        return 1;
    }
    let mut class = [0; 128];
    let n = GetClassNameW(h, class.as_mut_ptr(), 128);
    if matches!(
        String::from_utf16_lossy(&class[..n as usize]).as_str(),
        "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
    ) {
        return 1;
    }
    let mut hidden = 0u32;
    let mut rect = RECT::default();
    DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, (&raw mut hidden).cast(), 4);
    if hidden == 0
        && DwmGetWindowAttribute(
            h,
            DWMWA_EXTENDED_FRAME_BOUNDS as u32,
            (&raw mut rect).cast(),
            size_of::<RECT>() as u32,
        ) >= 0
        && rect.right > rect.left
        && rect.bottom > rect.top
    {
        stack.frames.push((h as usize, rect));
    }
    (stack.frames.len() < 8) as i32
}
fn clip(mut spans: Vec<(i32, i32)>, y: i32, above: &[Frame]) -> Vec<(i32, i32)> {
    for (_, r) in above {
        if r.top <= y && y < r.bottom {
            spans = spans
                .into_iter()
                .flat_map(|(l, h)| [(l, h.min(r.left)), (l.max(r.right), h)])
                .filter(|(l, h)| h > l)
                .collect();
        }
    }
    spans
}
pub fn surfaces(
    pet: &WebviewWindow,
    own: usize,
    area: Area,
    opts: &Options,
    dom: &Mutex<Vec<Surface>>,
    scanner: &mut Scanner,
) -> Vec<Surface> {
    let mut out = Vec::new();
    if !(opts.dom || opts.blocks || opts.shelves) {
        scanner.update(None);
        return out;
    }
    let mut stack = Stack {
        own,
        frames: Vec::new(),
    };
    {
        unsafe {
            EnumWindows(Some(collect), (&raw mut stack) as isize);
        }
    }
    let main = pet.get_webview_window("main");
    let app = main
        .as_ref()
        .and_then(|w| w.hwnd().ok())
        .map(|h| h.0 as usize);
    let active = unsafe { GetForegroundWindow() } as usize;
    let mut pid = 0;
    unsafe {
        GetWindowThreadProcessId(active as HWND, &mut pid);
    }
    let target = stack
        .frames
        .iter()
        .find(|(h, _)| opts.blocks && pid != std::process::id() && *h == active && Some(*h) != app)
        .copied();
    let blocks = scanner.update(target);
    for (i, (h, r)) in stack.frames.iter().enumerate() {
        let mut add = |kind: &str, id: i64, x: i32, end: i32, y: i32, bottom: i32| {
            if y < r.top || y >= r.bottom {
                return;
            }
            for (part, (l, u)) in clip(
                vec![(x.max(r.left), end.min(r.right))],
                y,
                &stack.frames[..i],
            )
            .into_iter()
            .enumerate()
            {
                if let Some(s) = area.shelf(l, u, y) {
                    out.push(Surface {
                        id: id * 16 + part as i64,
                        kind: kind.into(),
                        top: s.top,
                        left: s.left,
                        right: s.right,
                        bottom: area.logical(l, bottom.min(r.bottom)).1,
                    })
                }
            }
        };
        if opts.shelves {
            add("window", -(*h as i64), r.left, r.right, r.top, r.top)
        }
        if Some(*h) == app && opts.dom {
            if let Some(w) = &main {
                if let (Ok(origin), Ok(scale), Ok(items)) =
                    (w.inner_position(), w.scale_factor(), dom.lock())
                {
                    let px = |v: f64| (v * scale).round() as i32;
                    for s in items.iter() {
                        add(
                            "laifos_dom",
                            s.id,
                            origin.x + px(s.left),
                            origin.x + px(s.right),
                            origin.y + px(s.top),
                            origin.y + px(s.bottom),
                        )
                    }
                }
            }
        } else if *h == active {
            for (index, [l, t, u, b]) in blocks.iter().copied().enumerate() {
                add(
                    "app_block",
                    -((*h as i64) * 32 + index as i64 + 1),
                    l,
                    u,
                    t,
                    b,
                )
            }
        }
    }
    out.sort_by(|a, b| a.top.total_cmp(&b.top));
    out
}
#[test]
fn occlusion() {
    let front = RECT {
        left: 80,
        right: 140,
        top: 30,
        bottom: 200,
    };
    assert_eq!(
        clip(vec![(0, 220)], 50, &[(1, front)]),
        [(0, 80), (140, 220)]
    );
    assert_eq!(clip(vec![(0, 220)], 20, &[(1, front)]), [(0, 220)]);
}
