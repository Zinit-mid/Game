use crate::web_bundle::copy_project_assets;
use crate::ExportReport;
use anyhow::{Context, Result};
use game_core::GameProject;
use std::fs;
use std::path::Path;

/// Bundles `project.json` + assets alongside a prebuilt `bevy-runtime` native executable (if available).
/// When `runtime_binary` is present, the output folder is an immediately runnable standalone native game.
pub fn export_bevy_native_bundle(
    project_dir: Option<&Path>,
    project: &GameProject,
    output_dir: &Path,
    runtime_binary: Option<&Path>,
) -> Result<ExportReport> {
    fs::create_dir_all(output_dir)
        .with_context(|| format!("Không tạo được thư mục xuất Bevy {}", output_dir.display()))?;

    let copied_assets = copy_project_assets(project_dir, project, output_dir)?;
    let project_file = output_dir.join("project.json");
    fs::write(&project_file, serde_json::to_string_pretty(project)?)?;

    let mut notes = Vec::new();
    let exe_name = if cfg!(windows) {
        format!("{}.exe", sanitize_filename(&project.name))
    } else {
        sanitize_filename(&project.name)
    };
    let entry_file = if let Some(bin) = runtime_binary.filter(|p| p.is_file()) {
        let dst = output_dir.join(&exe_name);
        fs::copy(bin, &dst)?;
        notes.push(format!(
            "Đã đóng gói kèm Bevy Native Runtime ({}). Chạy trực tiếp để chơi không cần cài đặt.",
            exe_name
        ));
        dst
    } else {
        notes.push(
            "Đã xuất trọn bộ project.json + assets sẵn sàng cho Bevy Runtime. Biên dịch `cargo build -p bevy-runtime --release --features native-window` và đặt tệp thực thi cùng thư mục này để chạy độc lập.".into(),
        );
        project_file.clone()
    };

    fs::write(
        output_dir.join("README-BEVY.txt"),
        format!(
            "{}\n\nGói dữ liệu chuẩn cho Bevy Native Runtime (2D / 2.5D / 3D).\nChạy: {} --project project.json\n",
            project.name, exe_name
        ),
    )?;

    Ok(ExportReport {
        target: "Bevy Native Standalone".into(),
        output_dir: output_dir.to_path_buf(),
        entry_file,
        copied_assets,
        notes,
    })
}

fn sanitize_filename(name: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let trimmed = clean.trim_matches('-');
    if trimmed.is_empty() {
        "game-runtime".into()
    } else {
        trimmed.to_string()
    }
}
