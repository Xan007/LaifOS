use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT},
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

pub(super) fn is_shell_class(name: &str) -> bool {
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
