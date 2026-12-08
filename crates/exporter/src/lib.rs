pub mod bevy_bundle;
pub mod godot_exporter;
pub mod web_bundle;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ExportReport {
    pub target: String,
    pub output_dir: PathBuf,
    pub entry_file: PathBuf,
    pub copied_assets: usize,
    pub notes: Vec<String>,
}

pub use bevy_bundle::export_bevy_native_bundle;
pub use godot_exporter::export_godot4_project;
pub use web_bundle::export_web_standalone;
