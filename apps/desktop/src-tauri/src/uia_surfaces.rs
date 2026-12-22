use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};
use windows::Win32::{Foundation::HWND, System::Com::*, UI::Accessibility::*};
type Rect = [i32; 4];
type Key = (usize, Rect);
const LIMIT: Duration = Duration::from_millis(15);
fn allowed(nodes: usize, depth: usize, elapsed: Duration) -> bool {
    nodes < 90 && depth <= 5 && elapsed < LIMIT
}
fn insert(items: &mut Vec<Rect>, rect: Rect) {
    let [l, t, r, b] = rect;
    if items.len() < 12
        && r.saturating_sub(l) >= 110
        && b.saturating_sub(t) >= 36
        && !items.iter().any(|p| p[1].abs_diff(t) <= 14)
    {
        items.push(rect)
    }
}
unsafe fn scan(api: &IUIAutomation, handle: usize) -> Vec<Rect> {
    let start = Instant::now();
    let mut out = Vec::new();
    let Ok(root) = api.ElementFromHandle(HWND(handle as _)) else {
        return out;
    };
    let Ok(walker) = api.RawViewWalker() else {
        return out;
    };
    let mut stack = vec![(root, 0)];
    let mut nodes = 0;
    while let Some((node, depth)) = stack.pop() {
        if !allowed(nodes, depth, start.elapsed()) || out.len() == 12 {
            break;
        }
        nodes += 1;
        if depth > 0 {
            if let Ok(kind) = node.CurrentControlType() {
                if [
                    UIA_PaneControlTypeId,
                    UIA_GroupControlTypeId,
                    UIA_ToolBarControlTypeId,
                    UIA_TabControlTypeId,
                    UIA_EditControlTypeId,
                    UIA_ListControlTypeId,
                    UIA_DocumentControlTypeId,
                ]
                .contains(&kind)
                {
                    if let Ok(r) = node.CurrentBoundingRectangle() {
                        insert(&mut out, [r.left, r.top, r.right, r.bottom]);
                    }
                }
            }
            if nodes + stack.len() < 90 {
                if let Ok(next) = walker.GetNextSiblingElement(&node) {
                    stack.push((next, depth))
                }
            }
        }
        if depth < 5 && nodes + stack.len() < 90 {
            if let Ok(first) = walker.GetFirstChildElement(&node) {
                stack.push((first, depth + 1))
            }
        }
    }
    if start.elapsed() >= LIMIT {
        out.clear()
    }
    out
}
// COM providers can block inside a single RPC. Isolate them from Tauri and
// arm the parent watchdog only after COM initialization has completed.
pub fn helper() {
    unsafe {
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
                let result = if windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow()
                    as usize
                    == handle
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
            if rx.recv_timeout(Duration::from_secs(3)).is_ok() {
                loop {
                    let start = Instant::now();
                    if writeln!(input, "{}", key.0).is_err() {
                        break;
                    }
                    let Ok(data) = rx.recv_timeout(LIMIT.saturating_sub(start.elapsed())) else {
                        break;
                    };
                    if start.elapsed() >= LIMIT {
                        break;
                    }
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
type Channel = (mpsc::Sender<Key>, mpsc::Receiver<(Key, Vec<Rect>)>);
#[derive(Default)]
pub struct Scanner {
    key: Option<Key>,
    deadline: Option<Instant>,
    last_input: u32,
    cache: Vec<Rect>,
    channel: Option<Channel>,
}
impl Scanner {
    pub fn update(
        &mut self,
        target: Option<(usize, windows_sys::Win32::Foundation::RECT)>,
    ) -> &[Rect] {
        let key = target.map(|(h, r)| (h, [r.left, r.top, r.right, r.bottom]));
        let Some(k) = key else {
            *self = Self::default();
            return &[];
        };
        let idle = crate::pet_windows::idle().unwrap_or_default();
        if self.key != key || idle < self.last_input.saturating_add(100) {
            if self.key != key {
                self.cache.clear()
            }
            self.key = key;
            self.deadline = Some(Instant::now() + Duration::from_millis(500));
        }
        self.last_input = idle;
        if self.deadline.is_some_and(|d| Instant::now() >= d) {
            self.deadline = None;
            self.cache.clear();
            let (tx, _) = self.channel.get_or_insert_with(|| {
                let (tx, requests) = mpsc::channel();
                let (results, rx) = mpsc::channel();
                thread::spawn(move || worker(requests, results));
                (tx, rx)
            });
            let _ = tx.send(k);
        }
        if let Some((_, rx)) = &self.channel {
            while let Ok((id, data)) = rx.try_recv() {
                if id == k {
                    self.cache = data
                }
            }
        }
        &self.cache
    }
}
#[test]
fn limits() {
    let mut items = vec![];
    insert(&mut items, [0, 0, 109, 100]);
    insert(&mut items, [0, 0, 110, 35]);
    assert!(items.is_empty());
    insert(&mut items, [0, 0, 110, 36]);
    insert(&mut items, [0, 14, 110, 60]);
    assert_eq!(items.len(), 1);
    for t in 1..30 {
        insert(&mut items, [0, t * 20, 200, t * 20 + 40])
    }
    assert_eq!(items.len(), 12);
    assert!(allowed(89, 5, Duration::ZERO));
    assert!(!allowed(90, 5, Duration::ZERO));
    assert!(!allowed(1, 6, Duration::ZERO) && !allowed(1, 1, LIMIT));
}
