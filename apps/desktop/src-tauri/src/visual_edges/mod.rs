mod rgb_detect;
mod rgb_helpers;
mod scanner;
mod types;
mod worker;
#[cfg(test)]
mod tests_detect;
#[cfg(test)]
mod tests_scanner;

pub use rgb_detect::{detect_edges_rgb, map_buffer_to_physical};
pub use scanner::EdgeScanner;
pub use types::{Edge, EdgeDiagnostics, MaskRect, WallEdge};
pub use worker::{EdgeWorker, EdgeWorkerResult};
