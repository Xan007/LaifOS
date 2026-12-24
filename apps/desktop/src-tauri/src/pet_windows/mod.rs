mod fullscreen;
mod surfaces;
#[cfg(test)]
mod tests;

pub(crate) use fullscreen::should_pause_fullscreen;
pub use fullscreen::{busy, busy_reason, cursor, exclude_from_capture, idle};
pub use surfaces::surfaces;
