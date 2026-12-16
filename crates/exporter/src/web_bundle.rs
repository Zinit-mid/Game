use crate::ExportReport;
use anyhow::{Context, Result};
use game_core::GameProject;
use std::fs;
use std::path::Path;

const STANDALONE_RUNTIME_JS: &str = include_str!("standalone_runtime.js");

/// Exports a fully playable standalone HTML5/Canvas (2D & 2.5D Isometric/Y-Sort) game bundle.
/// Embeds `project.json` in `index.html` as well as writing `project.json` on disk so it
/// plays both via `file://` (double-clicking `index.html`) and via any static HTTP server.
pub fn export_web_standalone(
    project_dir: Option<&Path>,
    project: &GameProject,
    output_dir: &Path,
) -> Result<ExportReport> {
    fs::create_dir_all(output_dir)
        .with_context(|| format!("Không tạo được thư mục xuất {}", output_dir.display()))?;

    let copied_assets = copy_project_assets(project_dir, project, output_dir)?;
    let project_json = serde_json::to_string_pretty(project)?;
    fs::write(output_dir.join("project.json"), &project_json)?;
    let terrain = include_str!("../../../apps/studio/src/runtime/terrain.js")
        .replacen("export default function", "function", 1);
    let figure = include_str!("../../../apps/studio/src/runtime/figure.js")
        .replacen("export default function", "function", 1);
    let runtime = format!("(function () {{\n{terrain}\n{figure}\n{STANDALONE_RUNTIME_JS}\n}})();");
    fs::write(output_dir.join("runtime.js"), runtime)?;

    // Escape closing </script> tags for safe inline embedding
    let safe_inline_json = project_json.replace("</", "<\\/");
    let title = html_escape(&project.name);
    let html = format!(
        r#"<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      background: #0d1414;
      color: #e6efe9;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      gap: 10px;
      padding: 12px;
    }}
    .bar {{
      width: min(1080px, 100%);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 14px;
      background: #152120;
      border: 1px solid #263b38;
      border-radius: 8px;
      font-size: 13px;
    }}
    .bar strong {{ color: #67d8c5; }}
    .bar button {{
      background: #1e3330;
      color: #e6efe9;
      border: 1px solid #355853;
      border-radius: 6px;
      padding: 5px 10px;
      cursor: pointer;
      font-size: 12px;
    }}
    .bar button:hover {{ background: #274440; }}
    canvas {{
      width: min(1080px, 100%);
      aspect-ratio: 16 / 9;
      background: #101918;
      border: 1px solid #263b38;
      border-radius: 10px;
      display: block;
      image-rendering: pixelated;
    }}
    .help {{
      font-size: 12px;
      color: #9bb3ad;
      text-align: center;
    }}
  </style>
</head>
<body>
  <div class="bar">
    <div><strong>{title}</strong> <span id="map-label"></span></div>
    <div style="display:flex;gap:8px;align-items:center;">
      <button id="btn-mode" type="button">Đổi góc nhìn 2D / 2.5D</button>
      <button id="btn-reset" type="button">Chơi lại</button>
    </div>
  </div>
  <canvas id="game-canvas" width="1080" height="608"></canvas>
  <div class="help">WASD / Phím mũi tên: Di chuyển · Space / J: Thanh Vân Trảm · K: Ngự Kiếm · L: Hồi máu · E: Nói chuyện NPC</div>
  <script>window.__GAME_PROJECT__ = {safe_inline_json};</script>
  <script src="runtime.js"></script>
</body>
</html>
"#
    );

    let entry_file = output_dir.join("index.html");
    fs::write(&entry_file, html)?;

    Ok(ExportReport {
        target: "HTML5 / WebGL Standalone".into(),
        output_dir: output_dir.to_path_buf(),
        entry_file,
        copied_assets,
        notes: vec![
            "Mở trực tiếp index.html bằng trình duyệt (Chrome/Edge/Firefox) để chơi ngay.".into(),
            "Hỗ trợ chuyển đổi trực tiếp giữa góc nhìn 2D Top-Down và 2.5D Isometric.".into(),
        ],
    })
}

pub(crate) fn copy_project_assets(
    project_dir: Option<&Path>,
    project: &GameProject,
    output_dir: &Path,
) -> Result<usize> {
    let Some(base) = project_dir else {
        return Ok(0);
    };
    let mut copied = 0usize;
    for asset in &project.assets {
        let src = base.join(&asset.relative_path);
        if src.is_file() {
            let dst = output_dir.join(&asset.relative_path);
            if let Some(parent) = dst.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(&src, &dst)?;
            copied += 1;
        }
    }
    Ok(copied)
}

fn html_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
