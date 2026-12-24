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
pub fn exclude_from_capture(hwnd: usize) -> bool {
    unsafe { SetWindowDisplayAffinity(hwnd as HWND, WDA_EXCLUDEFROMCAPTURE) != 0 }
}
pub fn busy() -> bool {
    busy_reason().is_some()
}
pub fn busy_reason() -> Option<&'static str> {
    let mut state = 0;
    let quns = unsafe {
        if SHQueryUserNotificationState(&mut state) >= 0 {
            state
        } else {
            0
        }
    };
    unsafe {
        let h = GetForegroundWindow();
        if h.is_null() || h == GetShellWindow() || IsIconic(h) != 0 {
            return None;
        }
        let mut pid = 0;
        GetWindowThreadProcessId(h, &mut pid);
        if pid == std::process::id() {
            return None;
        }
        let mut class = [0; 128];
        let n = GetClassNameW(h, class.as_mut_ptr(), 128);
        if n <= 0 || is_shell_class(&String::from_utf16_lossy(&class[..n as usize])) {
            return None;
        }
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let mut rect = RECT::default();
        if GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONULL), &mut info) == 0
            || GetWindowRect(h, &mut rect) == 0
        {
            return None;
        }
        let style = GetWindowLongW(h, GWL_STYLE) as u32;
        let ex_style = GetWindowLongW(h, GWL_EXSTYLE) as u32;
        should_pause_fullscreen(
            quns,
            style,
            ex_style,
            IsZoomed(h) != 0,
            rect,
            info.rcMonitor,
        )
        .then_some("fullscreen")
    }
}
fn is_shell_class(name: &str) -> bool {
    matches!(
        name,
        "WorkerW"
            | "Progman"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Windows.UI.Core.CoreWindow"
            | "XamlExplorerHostIslandWindow"
            | "ForegroundStaging"
            | "MultitaskingViewFrame"
            | "Windows.UI.Input.InputSite.WindowClass"
    )
}
fn covers_monitor(rect: RECT, monitor: RECT) -> bool {
    let mw = (monitor.right - monitor.left).max(1) as i64;
    let mh = (monitor.bottom - monitor.top).max(1) as i64;
    let ix = (rect.right.min(monitor.right) - rect.left.max(monitor.left)).max(0) as i64;
    let iy = (rect.bottom.min(monitor.bottom) - rect.top.max(monitor.top)).max(0) as i64;
    // Strict >= 99% coverage of FULL monitor (including taskbar area, not work_area).
    ix * 100 >= mw * 99 && iy * 100 >= mh * 99
}
pub(crate) fn should_pause_fullscreen(
    quns: i32,
    style: u32,
    ex_style: u32,
    zoomed: bool,
    rect: RECT,
    monitor: RECT,
) -> bool {
    if (ex_style & WS_EX_TOOLWINDOW) != 0 {
        return false;
    }
    if !covers_monitor(rect, monitor) {
        return false;
    }
    let d3d_fullscreen = quns == QUNS_RUNNING_D3D_FULL_SCREEN;
    let borderless_f11 = !zoomed && (style & WS_CAPTION) == 0;
    d3d_fullscreen || borderless_f11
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
    let m = RECT {
        left: 0,
        top: 0,
        right: 1920,
        bottom: 1080,
    };
    let maximized = RECT {
        left: 0,
        top: 0,
        right: 1920,
        bottom: 1032, // Leaves taskbar visible (~95.5% height)
    };
    // Real fullscreen (covers >= 99% of full monitor + no caption or D3D fullscreen) pauses.
    assert!(should_pause_fullscreen(
        QUNS_RUNNING_D3D_FULL_SCREEN,
        WS_CAPTION,
        0,
        false,
        m,
        m
    ));
    assert!(should_pause_fullscreen(
        QUNS_ACCEPTS_NOTIFICATIONS,
        0,
        0,
        false,
        m,
        m
    ));
    // Maximized normal window with QUNS_BUSY / QUNS_QUIET_TIME / QUNS_RUNNING_D3D_FULL_SCREEN must NEVER pause.
    assert!(!should_pause_fullscreen(
        QUNS_BUSY,
        WS_CAPTION,
        0,
        true,
        maximized,
        m
    ));
    assert!(!should_pause_fullscreen(
        QUNS_QUIET_TIME,
        WS_CAPTION,
        0,
        true,
        maximized,
        m
    ));
    assert!(!should_pause_fullscreen(
        QUNS_RUNNING_D3D_FULL_SCREEN,
        WS_CAPTION,
        0,
        true,
        maximized,
        m
    ));
    assert!(!should_pause_fullscreen(
        QUNS_ACCEPTS_NOTIFICATIONS,
        WS_CAPTION,
        0,
        false,
        m,
        m
    ));
    assert!(!should_pause_fullscreen(
        QUNS_ACCEPTS_NOTIFICATIONS,
        0,
        WS_EX_TOOLWINDOW,
        false,
        m,
        m
    ));
    assert!(!should_pause_fullscreen(
        QUNS_ACCEPTS_NOTIFICATIONS,
        0,
        0,
        true,
        m,
        m
    ));
    assert!(is_shell_class("Windows.UI.Core.CoreWindow"));
}

use crate::surface_occlusion::subtract_intervals;
use crate::surface_scene::SurfaceScene;
use crate::uia_surfaces::Scanner;
use crate::visual_edges::{EdgeDiagnostics, EdgeWorker, MaskRect};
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
        && rect.right - rect.left >= 24
        && rect.bottom - rect.top >= 24
    {
        stack.frames.push((h as usize, rect));
    }
    1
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
#[allow(clippy::too_many_arguments)]
pub fn surfaces(
    pet: &WebviewWindow,
    own: usize,
    area: Area,
    opts: &Options,
    dom: &Mutex<Vec<Surface>>,
    scanner: &mut Scanner,
    edges: &EdgeWorker,
    scene: &mut SurfaceScene,
    phys_masks: Vec<MaskRect>,
    phys_probes: Vec<crate::detection::universal::PetProbePx>,
    excluded_from_capture: bool,
) -> (Vec<Surface>, EdgeDiagnostics) {
    let mut out = Vec::new();
    if !(opts.dom || opts.blocks || opts.shelves || opts.visual_edges) {
        scanner.update_all(&[]);
        edges.clear();
        return (out, EdgeDiagnostics::default());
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
    let own_pid = std::process::id();
    let targets: Vec<(usize, RECT)> = if opts.blocks {
        let mut cands: Vec<(usize, RECT)> = stack
            .frames
            .iter()
            .enumerate()
            .filter(|(i, (_, rect))| {
                let l = rect.left.max(area.x);
                let t = rect.top.max(area.y);
                let u = rect.right.min(area.x + area.w as i32);
                let b = rect.bottom.min(area.y + area.h as i32);
                l < u
                    && t < b
                    && !stack.frames[..*i].iter().any(|(_, front)| {
                        front.left <= l && front.right >= u && front.top <= t && front.bottom >= b
                    })
            })
            .map(|(_, frame)| frame)
            .filter(|(h, _)| {
                if Some(*h) == app {
                    return false;
                }
                let mut pid = 0;
                unsafe {
                    GetWindowThreadProcessId(*h as HWND, &mut pid);
                }
                pid != own_pid
            })
            .copied()
            .collect();
        cands.sort_by_key(|(_, r)| {
            let area_px = (r.right - r.left).max(0) as i64 * (r.bottom - r.top).max(0) as i64;
            std::cmp::Reverse(area_px)
        });
        cands
    } else {
        Vec::new()
    };
    let blocks_map = scanner.update_all(&targets);
    for (i, (h, r)) in stack.frames.iter().enumerate() {
        let owner = Some(*h as i64);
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
                        owner,
                        axis: Some("x".into()),
                        role: Some("floor".into()),
                        confidence: Some(1.0),
                    })
                }
            }
        };
        if opts.shelves {
            add("window", -(*h as i64), r.left, r.right, r.top, r.top);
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
        } else if opts.blocks && Some(*h) != app {
            if let Some(blocks) = blocks_map.get(h) {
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
        if opts.shelves {
            // Emit climbable left/right window edges as vertical walls.
            for (side_idx, edge_x) in [r.left, r.right].into_iter().enumerate() {
                let probe = if side_idx == 0 { r.left } else { r.right - 1 };
                let (lx, _) = area.logical(edge_x, r.top);
                if lx < 0.0 || lx > area.w as f64 / area.scale {
                    continue;
                }
                for (top, bottom) in visible_wall(
                    probe,
                    r.top.max(area.y),
                    r.bottom.min(area.y + area.h as i32),
                    &stack.frames[..i],
                ) {
                    let ly0 = area.logical(edge_x, top).1;
                    let ly1 = area.logical(edge_x, bottom).1;
                    if ly1 - ly0 < 60.0 {
                        continue;
                    }
                    out.push(Surface {
                        id: -(*h as i64) * 32 - 100 - side_idx as i64,
                        kind: "window".into(),
                        left: lx,
                        right: lx,
                        top: ly0,
                        bottom: ly1,
                        owner,
                        axis: Some("y".into()),
                        role: Some("wall".into()),
                        confidence: Some(1.0),
                    });
                }
            }
        }
    }
    let (visual_edges, visual_walls, diag) = edges.update(
        opts.visual_edges,
        area.x,
        area.y,
        area.w,
        area.h,
        area.scale,
        phys_masks,
        phys_probes,
        excluded_from_capture,
    );
    for edge in visual_edges {
        if let Some(s) = area.shelf(edge.left, edge.right, edge.top) {
            if s.top < 28.0
                && out.iter().any(|existing| {
                    existing.kind == "window" && existing.axis.as_deref() != Some("y")
                })
            {
                continue;
            }
            // Exact interval subtraction: never discard an entire 800px visual edge because a 100px UIA block overlaps it.
            let cuts: Vec<(f64, f64)> = out
                .iter()
                .filter(|existing| {
                    existing.axis.as_deref() != Some("y") && (existing.top - s.top).abs() <= 2.0
                })
                .map(|existing| (existing.left, existing.right))
                .collect();
            for (part, (left, right)) in subtract_intervals((s.left, s.right), &cuts, 20.0)
                .into_iter()
                .enumerate()
            {
                out.push(Surface {
                    id: 1_000_000 + edge.id * 16 + part as i64,
                    kind: "visual_edge".into(),
                    top: s.top,
                    left,
                    right,
                    bottom: s.top,
                    owner: None,
                    axis: Some("x".into()),
                    role: Some("floor".into()),
                    confidence: Some(0.85),
                });
            }
        }
    }
    for wall in visual_walls {
        let (lx, ly0) = area.logical(wall.x, wall.top);
        let (_, ly1) = area.logical(wall.x, wall.bottom);
        if ly1 - ly0 >= 60.0 {
            out.push(Surface {
                id: wall.id,
                kind: "visual_edge".into(),
                left: lx,
                right: lx,
                top: ly0,
                bottom: ly1,
                owner: None,
                axis: Some("y".into()),
                role: Some("wall".into()),
                confidence: Some(0.75),
            });
        }
    }
    out.sort_by(|a, b| a.top.total_cmp(&b.top));
    let stable = scene.update(out);
    (stable, diag)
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
    // Maximized foreground window completely occludes background laifos_dom and app_block spans.
    let maximized = RECT {
        left: 0,
        right: 1920,
        top: 0,
        bottom: 1040,
    };
    assert!(clip(vec![(120, 900)], 300, &[(2, maximized)]).is_empty());
    assert!(clip(vec![(0, 1920)], 0, &[(2, maximized)]).is_empty());
}

fn visible_wall(x: i32, top: i32, bottom: i32, above: &[Frame]) -> Vec<(i32, i32)> {
    if bottom <= top {
        return Vec::new();
    }
    let cuts: Vec<_> = above
        .iter()
        .filter(|(_, r)| r.left <= x && x < r.right)
        .map(|(_, r)| (r.top as f64, r.bottom as f64))
        .collect();
    subtract_intervals((top as f64, bottom as f64), &cuts, 1.0)
        .into_iter()
        .map(|(a, b)| (a as i32, b as i32))
        .collect()
}

#[test]
fn walls_are_clipped_at_the_visible_inside_pixel() {
    let front = RECT {
        left: 30,
        right: 90,
        top: 100,
        bottom: 300,
    };
    assert_eq!(
        visible_wall(89, 0, 500, &[(1, front)]),
        [(0, 100), (300, 500)]
    );
    assert_eq!(visible_wall(90, 0, 500, &[(1, front)]), [(0, 500)]);
}
