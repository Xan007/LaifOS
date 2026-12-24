use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::thread;
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, GetMessageW, PeekMessageW, PostThreadMessageW, TranslateMessage,
    EVENT_OBJECT_DESTROY, EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_REORDER, EVENT_OBJECT_SHOW,
    EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND, EVENT_SYSTEM_MINIMIZESTART,
    EVENT_SYSTEM_MOVESIZEEND, EVENT_SYSTEM_MOVESIZESTART, MSG, PM_NOREMOVE, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS, WM_QUIT,
};

static GENERATION: AtomicU64 = AtomicU64::new(1);

unsafe extern "system" fn on_win_event(
    _hook: HWINEVENTHOOK,
    _event: u32,
    _hwnd: windows_sys::Win32::Foundation::HWND,
    id_object: i32,
    id_child: i32,
    _thread: u32,
    _time: u32,
) {
    // Only react to top-level window / object events (OBJID_WINDOW == 0).
    if id_object == 0 && id_child == 0 {
        GENERATION.fetch_add(1, Ordering::Relaxed);
    }
}

pub struct WindowEventWatcher {
    thread_id: u32,
}

impl Default for WindowEventWatcher {
    fn default() -> Self {
        let (ready, receiver) = mpsc::sync_channel(1);
        thread::spawn(move || unsafe {
            // Create the message queue before publishing the ID to Drop.
            let mut msg = MSG::default();
            PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);
            if ready.send(GetCurrentThreadId()).is_err() {
                return;
            }
            let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
            let ranges = [
                (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
                (EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND),
                (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
                (EVENT_OBJECT_SHOW, EVENT_OBJECT_REORDER),
                (EVENT_OBJECT_DESTROY, EVENT_OBJECT_DESTROY),
                (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE),
            ];
            let mut hooks = Vec::with_capacity(ranges.len());
            for (min_ev, max_ev) in ranges {
                let h = SetWinEventHook(
                    min_ev,
                    max_ev,
                    std::ptr::null_mut(),
                    Some(on_win_event),
                    0,
                    0,
                    flags,
                );
                if !h.is_null() {
                    hooks.push(h);
                }
            }
            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            for h in hooks {
                UnhookWinEvent(h);
            }
        });
        Self {
            thread_id: receiver.recv().unwrap_or_default(),
        }
    }
}

impl WindowEventWatcher {
    pub fn generation(&self) -> u64 {
        GENERATION.load(Ordering::Relaxed)
    }
}

impl Drop for WindowEventWatcher {
    fn drop(&mut self) {
        let tid = self.thread_id;
        if tid != 0 {
            unsafe {
                PostThreadMessageW(tid, WM_QUIT, 0, 0);
            }
        }
    }
}
