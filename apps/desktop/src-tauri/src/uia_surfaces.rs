use std::{
    collections::{HashMap, HashSet, VecDeque},
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};
use windows::Win32::{
    Foundation::HWND,
    System::Com::*,
    UI::Accessibility::*,
    UI::HiDpi::{SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2},
};
type Rect = [i32; 4];
type Key = (usize, Rect);
const LIMIT: Duration = Duration::from_millis(350);
const IPC_GRACE: Duration = Duration::from_millis(150);
const MAX_NODES: usize = 360;
const MAX_DEPTH: usize = 8;
const MAX_BLOCKS: usize = 32;
fn allowed(nodes: usize, depth: usize, elapsed: Duration) -> bool {
    nodes < MAX_NODES && depth <= MAX_DEPTH && elapsed < LIMIT
}
fn insert(items: &mut Vec<Rect>, rect: Rect) {
    let [l, t, r, b] = rect;
    if items.len() < MAX_BLOCKS
        && r.saturating_sub(l) >= 80
        && b.saturating_sub(t) >= 28
        && !items
            .iter()
            .any(|p| p[1].abs_diff(t) <= 10 && p[0].abs_diff(l) <= 24)
    {
        items.push(rect)
    }
}
unsafe fn scan(api: &IUIAutomation, handle: usize) -> Vec<Rect> {
    let start = Instant::now();
    let mut out = Vec::new();
    let Ok(cache_req) = api.CreateCacheRequest() else {
        return out;
    };
    let _ = cache_req.AddProperty(UIA_BoundingRectanglePropertyId);
    let _ = cache_req.AddProperty(UIA_ControlTypePropertyId);
    let _ = cache_req.AddProperty(UIA_IsOffscreenPropertyId);

    let Ok(root) = api.ElementFromHandleBuildCache(HWND(handle as _), &cache_req) else {
        return out;
    };
    let root_rect = root.CachedBoundingRectangle().ok();
    let Ok(walker) = api.ControlViewWalker() else {
        return out;
    };
    // BFS traversal ensures top-level visible panes/toolbars/inputs are found before deep subtrees.
    let mut queue = VecDeque::new();
    queue.push_back((root, 0usize));
    let mut nodes = 0usize;
    while let Some((node, depth)) = queue.pop_front() {
        if !allowed(nodes, depth, start.elapsed()) || out.len() == MAX_BLOCKS {
            break;
        }
        nodes += 1;
        if depth > 0 {
            if node.CachedIsOffscreen().is_ok_and(|off| off.as_bool()) {
                if nodes + queue.len() < MAX_NODES {
                    if let Ok(next) = walker.GetNextSiblingElementBuildCache(&node, &cache_req) {
                        queue.push_back((next, depth));
                    }
                }
                continue;
            }
            if let Ok(kind) = node.CachedControlType() {
                if [
                    UIA_PaneControlTypeId,
                    UIA_GroupControlTypeId,
                    UIA_ToolBarControlTypeId,
                    UIA_TabControlTypeId,
                    UIA_EditControlTypeId,
                    UIA_ListControlTypeId,
                    UIA_DocumentControlTypeId,
                    UIA_DataGridControlTypeId,
                    UIA_TreeControlTypeId,
                    UIA_MenuBarControlTypeId,
                    UIA_HeaderControlTypeId,
                ]
                .contains(&kind)
                {
                    if let Ok(r) = node.CachedBoundingRectangle() {
                        let covers_root = root_rect.is_some_and(|rr| {
                            r.right.saturating_sub(r.left)
                                >= rr.right.saturating_sub(rr.left).saturating_sub(8)
                                && r.bottom.saturating_sub(r.top)
                                    >= rr.bottom.saturating_sub(rr.top).saturating_sub(8)
                        });
                        if !covers_root {
                            insert(&mut out, [r.left, r.top, r.right, r.bottom]);
                        }
                    }
                }
            }
            if nodes + queue.len() < MAX_NODES {
                if let Ok(next) = walker.GetNextSiblingElementBuildCache(&node, &cache_req) {
                    queue.push_back((next, depth));
                }
            }
        }
        if depth < MAX_DEPTH && nodes + queue.len() < MAX_NODES {
            if let Ok(first) = walker.GetFirstChildElementBuildCache(&node, &cache_req) {
                queue.push_back((first, depth + 1));
            }
        }
    }
    out
}
// COM providers can block inside a single RPC. Isolate them from Tauri and
// arm the parent watchdog only after COM initialization has completed.
pub fn helper() {
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
            return;
        }
        if let Ok(api) =
            CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
        {
            println!("ready");
            for input in std::io::stdin().lock().lines().map_while(Result::ok) {
                let Ok(handle) = input.parse::<usize>() else {
                    break;
                };
                let result = if windows_sys::Win32::UI::WindowsAndMessaging::IsWindow(
                    handle as windows_sys::Win32::Foundation::HWND,
                ) != 0
                {
                    scan(&api, handle)
                } else {
                    vec![]
                };
                println!("{}", serde_json::to_string(&result).unwrap_or_default());
            }
        }
        CoUninitialize();
    }
}
fn worker(requests: mpsc::Receiver<Key>, results: mpsc::Sender<(Key, Vec<Rect>)>) {
    while let Ok(mut key) = requests.recv() {
        let Ok(exe) = std::env::current_exe() else {
            break;
        };
        let Ok(mut child) = Command::new(exe)
            .arg("--pet-geometry")
            .creation_flags(0x08000000)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
        else {
            break;
        };
        if let (Some(mut input), Some(output)) = (child.stdin.take(), child.stdout.take()) {
            let (tx, rx) = mpsc::channel();
            thread::spawn(move || {
                for line in BufReader::new(output).lines().map_while(Result::ok) {
                    if tx.send(line).is_err() {
                        break;
                    }
                }
            });
            if rx.recv_timeout(Duration::from_secs(4)).is_ok() {
                loop {
                    let start = Instant::now();
                    if writeln!(input, "{}", key.0).is_err() {
                        break;
                    }
                    let timeout = (LIMIT + IPC_GRACE).saturating_sub(start.elapsed());
                    let Ok(data) = rx.recv_timeout(timeout) else {
                        break;
                    };
                    let _ = results.send((key, serde_json::from_str(&data).unwrap_or_default()));
                    let Ok(next) = requests.recv_timeout(Duration::from_secs(15)) else {
                        break;
                    };
                    key = next;
                }
            }
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}
type Channel = (mpsc::SyncSender<Key>, mpsc::Receiver<(Key, Vec<Rect>)>);
struct CachedWindow {
    rect: Rect,
    next_scan: Option<Instant>,
    expires: Option<Instant>,
}
#[derive(Default)]
pub struct Scanner {
    windows: HashMap<usize, CachedWindow>,
    blocks_view: HashMap<usize, Vec<Rect>>,
    cursor: usize,
    channel: Option<Channel>,
}
impl Scanner {
    pub fn update_all(
        &mut self,
        targets: &[(usize, windows_sys::Win32::Foundation::RECT)],
    ) -> &HashMap<usize, Vec<Rect>> {
        if targets.is_empty() {
            *self = Self::default();
            return &self.blocks_view;
        }
        let now = Instant::now();
        let live: HashSet<usize> = targets.iter().map(|(h, _)| *h).collect();
        self.windows.retain(|h, _| live.contains(h));
        self.blocks_view.retain(|h, _| live.contains(h));

        for (h, r) in targets {
            let rect = [r.left, r.top, r.right, r.bottom];
            match self.windows.get_mut(h) {
                Some(entry) if entry.rect == rect => {
                    if entry.expires.is_some_and(|deadline| now >= deadline) {
                        self.blocks_view.remove(h);
                        entry.expires = None;
                    }
                }
                Some(entry) => {
                    entry.rect = rect;
                    entry.expires = None;
                    entry.next_scan = Some(now + Duration::from_millis(180));
                    self.blocks_view.remove(h);
                }
                None => {
                    self.windows.insert(
                        *h,
                        CachedWindow {
                            rect,
                            next_scan: Some(now),
                            expires: None,
                        },
                    );
                }
            }
        }

        // Scan at most one due visible window per tick (round-robin) so caches stay fresh without bursts.
        let count = targets.len();
        for step in 0..count {
            let idx = (self.cursor + step) % count;
            let (h, r) = targets[idx];
            let rect = [r.left, r.top, r.right, r.bottom];
            if let Some(entry) = self.windows.get_mut(&h) {
                if entry.next_scan.is_some_and(|t| now >= t) {
                    let (tx, _) = self.channel.get_or_insert_with(|| {
                        let (tx, requests) = mpsc::sync_channel(1);
                        let (results, rx) = mpsc::channel();
                        thread::spawn(move || worker(requests, results));
                        (tx, rx)
                    });
                    match tx.try_send((h, rect)) {
                        Ok(()) => {
                            entry.next_scan = Some(now + Duration::from_secs(if idx == 0 { 2 } else { 4 }));
                            self.cursor = (idx + 1) % count;
                        }
                        Err(mpsc::TrySendError::Full(_)) => {}
                        Err(mpsc::TrySendError::Disconnected(_)) => self.channel = None,
                    }
                    break;
                }
            }
        }

        if let Some((_, rx)) = &self.channel {
            while let Ok(((h, rect), data)) = rx.try_recv() {
                if let Some(entry) = self.windows.get_mut(&h) {
                    if entry.rect == rect {
                        entry.expires = Some(now + Duration::from_secs(6));
                        self.blocks_view.insert(h, data);
                    }
                }
            }
        }
        &self.blocks_view
    }
}
#[test]
fn limits() {
    let mut items = vec![];
    insert(&mut items, [0, 0, 79, 100]);
    insert(&mut items, [0, 0, 80, 27]);
    assert!(items.is_empty());
    insert(&mut items, [0, 0, 80, 28]);
    insert(&mut items, [0, 10, 110, 60]);
    assert_eq!(items.len(), 1);
    for t in 1..40 {
        insert(&mut items, [0, t * 20, 200, t * 20 + 40])
    }
    assert_eq!(items.len(), MAX_BLOCKS);
    assert!(allowed(MAX_NODES - 1, MAX_DEPTH, Duration::ZERO));
    assert!(!allowed(MAX_NODES, MAX_DEPTH, Duration::ZERO));
    assert!(!allowed(1, MAX_DEPTH + 1, Duration::ZERO) && !allowed(1, 1, LIMIT));
}

#[test]
fn stalled_provider_cannot_leave_permanent_blocks() {
    let mut scanner = Scanner::default();
    let now = Instant::now();
    scanner.windows.insert(1, CachedWindow {
        rect: [0, 0, 0, 0], next_scan: Some(now + Duration::from_secs(10)), expires: Some(now),
    });
    scanner.blocks_view.insert(1, vec![[20, 30, 180, 100]]);
    assert!(scanner.update_all(&[(1, Default::default())]).is_empty());
}
