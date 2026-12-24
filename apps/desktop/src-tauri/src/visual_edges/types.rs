use std::time::Duration;

pub(super) const INTERVAL: Duration = Duration::from_millis(120);
pub(super) const DOWNSCALE: i32 = 2;
pub(super) const PLANE_RGB_THRESHOLD: u8 = 10;
pub(super) const THIN_RGB_THRESHOLD: u8 = 11;
pub(super) const IMAGE_TOP_RGB_THRESHOLD: u8 = 15;
pub(super) const IMAGE_BODY_RGB_THRESHOLD: u8 = 10;
pub(super) const HORIZ_UNIFORM_MAX: u8 = 7;
pub(super) const VERT_FLAT_MAX: u8 = 6;
pub(super) const MIN_UPPER_UNIFORM_RATIO: f64 = 0.85;
pub(super) const MIN_IMAGE_CONTINUITY_RATIO: f64 = 0.88;
pub(super) const MIN_IMAGE_BODY_RATIO: f64 = 0.75;
#[cfg(test)]
pub(super) const MIN_LOGICAL_WIDTH_A: f64 = 64.0;
pub(super) const MIN_LOGICAL_WIDTH_B: f64 = 68.0;
pub(super) const MIN_GAP_TOLERANCE: usize = 2;
pub(super) const VERTICAL_NMS_LOGICAL: f64 = 26.0;
pub(super) const VERTICAL_NMS_OVERLAP: f64 = 0.30;
pub(super) const MAX_EDGES: usize = 32;
pub(super) const MATCH_OVERLAP_RATIO: f64 = 0.6;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Edge {
    pub id: i64,
    pub left: i32,
    pub right: i32,
    pub top: i32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WallEdge {
    pub id: i64,
    pub x: i32,
    pub top: i32,
    pub bottom: i32,
}

#[derive(Clone, Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeDiagnostics {
    pub backend: String,
    pub capture_ms: f32,
    pub detect_ms: f32,
    pub roi_ms: f32,
    pub roi_count: usize,
    pub dirty_tiles: usize,
    pub raw_candidates: usize,
    pub stable_count: usize,
    pub wall_count: usize,
    pub pause_reason: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MaskRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

#[derive(Clone, Copy, Debug)]
pub(super) struct TrackedEdge {
    pub id: i64,
    pub left: i32,
    pub right: i32,
    pub top: i32,
    pub hits: u8,
    pub missed_frames: u8,
}

#[derive(Clone, Copy, Debug)]
pub(super) struct Candidate {
    pub left: usize,
    pub right: usize,
    pub top: usize,
    pub strength: u32,
}
