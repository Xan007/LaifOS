use super::pet_overlay::{Area, Shelf};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT},
    Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS},
    System::SystemInformation::GetTickCount,
    UI::{
        Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
        Shell::*,
        WindowsAndMessaging::*,
    },
};
pub fn busy() -> bool {
    let mut state = 0;
    unsafe { SHQueryUserNotificationState(&mut state) >= 0 && paused(state) }
}
fn paused(state: i32) -> bool {
    matches!(
        state,
        QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
    )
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
pub fn shelf(own: usize, area: Area) -> Option<Shelf> {
    unsafe {
        let hwnd: HWND = GetForegroundWindow();
        if hwnd.is_null()
            || hwnd as usize == own
            || hwnd == GetShellWindow()
            || IsZoomed(hwnd) != 0
            || IsIconic(hwnd) != 0
            || IsWindowVisible(hwnd) == 0
        {
            return None;
        }
        let mut class = [0; 128];
        let n = GetClassNameW(hwnd, class.as_mut_ptr(), 128);
        if matches!(
            String::from_utf16_lossy(&class[..n as usize]).as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
        ) {
            return None;
        }
        let mut rect = RECT::default();
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS as u32,
            (&raw mut rect).cast(),
            size_of::<RECT>() as u32,
        ) < 0
        {
            return None;
        }
        area.shelf(rect.left, rect.right, rect.top)
    }
}
#[test]
fn notification_states() {
    assert!(
        paused(QUNS_BUSY) && paused(QUNS_RUNNING_D3D_FULL_SCREEN) && paused(QUNS_PRESENTATION_MODE)
    );
    assert!(!paused(QUNS_ACCEPTS_NOTIFICATIONS));
}
