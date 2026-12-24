#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct VFragment {
    pub x: usize,
    pub top: usize,
    pub bottom: usize,
    pub strength: u32,
}

const VERT_RGB_THRESHOLD: u8 = 10;
const FLAT_TOL: u8 = 6;
const MIN_WALL_FRAGMENT: usize = 24;

#[inline]
fn bgra_rgb(bgra: &[u8], w: usize, x: usize, y: usize) -> [u8; 3] {
    let i = (y * w + x) * 4;
    [bgra[i + 2], bgra[i + 1], bgra[i]]
}

#[inline]
fn max_diff(a: [u8; 3], b: [u8; 3]) -> u8 {
    a[0].abs_diff(b[0])
        .max(a[1].abs_diff(b[1]))
        .max(a[2].abs_diff(b[2]))
}

pub fn detect_tile(
    bgra: &[u8],
    w: usize,
    h: usize,
    x0: usize,
    y0: usize,
    x1: usize,
    y1: usize,
) -> Vec<VFragment> {
    let mut out = Vec::new();
    if w < 16 || h < 32 || bgra.len() < w * h * 4 {
        return out;
    }
    let col_start = x0.max(3);
    let col_end = x1.min(w.saturating_sub(3));
    let row_start = y0.max(1);
    let row_end = y1.min(h.saturating_sub(1));
    if col_end <= col_start || row_end <= row_start {
        return out;
    }

    // Scan contiguous rows and maintain one small run per column, including odd columns.
    #[derive(Clone, Copy, Default)]
    struct Run {
        top: usize,
        last: usize,
        sum: u32,
        count: u32,
    }
    let mut runs = vec![Run::default(); col_end - col_start];
    let mut finish = |x: usize, run: &mut Run| {
        if run.count > 0
            && (run.last + 1 - run.top >= MIN_WALL_FRAGMENT
                || run.top == row_start
                || run.last + 1 == row_end)
        {
            out.push(VFragment {
                x,
                top: run.top,
                bottom: run.last + 1,
                strength: run.sum / run.count,
            });
        }
        *run = Run::default();
    };
    for y in row_start..row_end {
        let begin = (y * w + col_start) * 4;
        let end = (y * w + col_end) * 4;
        if bgra[begin..end] == bgra[begin - 4..end - 4] {
            continue;
        }
        for (offset, run) in runs.iter_mut().enumerate() {
            let x = col_start + offset;
            let left = bgra_rgb(bgra, w, x - 1, y);
            let center = bgra_rgb(bgra, w, x, y);
            let step = max_diff(center, left);
            if step < VERT_RGB_THRESHOLD || max_diff(bgra_rgb(bgra, w, x - 2, y), left) > FLAT_TOL {
                continue;
            }
            let right = bgra_rgb(bgra, w, x + 1, y);
            let after = bgra_rgb(bgra, w, x + 2, y);
            let double_line =
                max_diff(center, right) <= FLAT_TOL && max_diff(after, left) <= FLAT_TOL;
            if !double_line && max_diff(right, after) > FLAT_TOL {
                continue;
            }
            if run.count > 0 && y > run.last + 3 {
                finish(x, run);
            }
            if run.count == 0 {
                run.top = y;
            }
            run.last = y;
            run.sum += step as u32;
            run.count += 1;
        }
    }
    for (offset, run) in runs.iter_mut().enumerate() {
        finish(col_start + offset, run);
    }
    out
}
