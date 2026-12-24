use super::fullscreen::{is_shell_class, should_pause_fullscreen};
use super::surfaces::{clip, visible_wall};
use windows_sys::Win32::{
    Foundation::RECT,
    UI::{Shell::*, WindowsAndMessaging::*},
};

#[test]
fn notification_states() {
    let m = RECT { left: 0, top: 0, right: 1920, bottom: 1080 };
    let maximized = RECT { left: 0, top: 0, right: 1920, bottom: 1032 };
    assert!(should_pause_fullscreen(QUNS_RUNNING_D3D_FULL_SCREEN, WS_CAPTION, 0, false, m, m));
    assert!(should_pause_fullscreen(QUNS_ACCEPTS_NOTIFICATIONS, 0, 0, false, m, m));
    assert!(!should_pause_fullscreen(QUNS_BUSY, WS_CAPTION, 0, true, maximized, m));
    assert!(!should_pause_fullscreen(QUNS_QUIET_TIME, WS_CAPTION, 0, true, maximized, m));
    assert!(!should_pause_fullscreen(QUNS_RUNNING_D3D_FULL_SCREEN, WS_CAPTION, 0, true, maximized, m));
    assert!(!should_pause_fullscreen(QUNS_ACCEPTS_NOTIFICATIONS, WS_CAPTION, 0, false, m, m));
    assert!(!should_pause_fullscreen(QUNS_ACCEPTS_NOTIFICATIONS, 0, WS_EX_TOOLWINDOW, false, m, m));
    assert!(!should_pause_fullscreen(QUNS_ACCEPTS_NOTIFICATIONS, 0, 0, true, m, m));
    assert!(is_shell_class("Windows.UI.Core.CoreWindow"));
}

#[test]
fn occlusion() {
    let front = RECT { left: 80, right: 140, top: 30, bottom: 200 };
    assert_eq!(clip(vec![(0, 220)], 50, &[(1, front)]), [(0, 80), (140, 220)]);
    assert_eq!(clip(vec![(0, 220)], 20, &[(1, front)]), [(0, 220)]);
    let maximized = RECT { left: 0, right: 1920, top: 0, bottom: 1040 };
    assert!(clip(vec![(120, 900)], 300, &[(2, maximized)]).is_empty());
    assert!(clip(vec![(0, 1920)], 0, &[(2, maximized)]).is_empty());
}

#[test]
fn walls_are_clipped_at_the_visible_inside_pixel() {
    let front = RECT { left: 30, right: 90, top: 100, bottom: 300 };
    assert_eq!(visible_wall(89, 0, 500, &[(1, front)]), [(0, 100), (300, 500)]);
    assert_eq!(visible_wall(90, 0, 500, &[(1, front)]), [(0, 500)]);
}
