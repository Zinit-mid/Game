mod state;

use asset_core::catalog::{self, Asset, Group};
use asset_core::installed_games;
use asset_core::jobs::{self, Control, Job};
use asset_core::model::SpriteRenderOptions;
use base64::Engine;
use exporter::{
    export_bevy_native_bundle, export_godot4_project, export_web_standalone, ExportReport,
};
use game_core::{
    create_starter_project, import_asset_from_catalog, import_file_asset, load_project,
    save_project, validate_project, GameProject, ProjectAssetRef, ViewMode,
};
use serde::{Deserialize, Serialize};
use state::AppState;
use std::path::PathBuf;
use std::process::Command;
use tauri::State;

#[derive(Clone, Debug, Serialize)]
pub struct ProjectEnvelope {
    pub project_dir: PathBuf,
    pub project: GameProject,
    pub warnings: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CatalogAssetItem {
    pub id: String,
    pub name: String,
    pub group: String,
    pub group_label: String,
    pub format: String,
    pub origin_display: String,
    pub size: u64,
    pub favorite: bool,
    pub previewable_image: bool,
    pub convertible_model: bool,
    pub is_audio: bool,
    pub detail: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct AssetPreviewResult {
    pub kind: String,
    pub data_url: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub metadata: Option<serde_json::Value>,
    pub message: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ScanReport {
    pub added_or_updated: usize,
    pub warnings: Vec<String>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Render3dSpriteRequest {
    pub asset_id: String,
    pub directions: u32,
    pub frame_size: u32,
    pub fps: u32,
    pub pitch_degrees: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct BevyLaunchReport {
    pub launched: bool,
    pub binary_path: Option<PathBuf>,
    pub message: String,
}

fn default_data_dir() -> PathBuf {
    if cfg!(windows) {
        std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
    } else {
        std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share"))
            })
    }
    .unwrap_or_else(std::env::temp_dir)
    .join("TruTienGameStudio")
}

fn to_catalog_item(asset: &Asset) -> CatalogAssetItem {
    let eff_group = asset.custom_group.unwrap_or(asset.group);
    let previewable_image = asset_core::media::is_previewable_image(asset);
    let convertible_model = asset_core::model::is_convertible_mesh(asset)
        || asset.format.eq_ignore_ascii_case("glb")
        || asset.format.eq_ignore_ascii_case("gltf");
    let is_audio = eff_group == Group::Audio;

    CatalogAssetItem {
        id: asset.id.clone(),
        name: asset.name.clone(),
        group: format!("{eff_group:?}"),
        group_label: eff_group.label().to_string(),
        format: asset.format.clone(),
        origin_display: asset.origin.display(),
        size: asset.size,
        favorite: asset.favorite,
        previewable_image,
        convertible_model,
        is_audio,
        detail: asset.detail.clone(),
    }
}

#[tauri::command]
fn get_active_project(state: State<'_, AppState>) -> Result<ProjectEnvelope, String> {
    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let project = state
        .active_project
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let warnings = validate_project(&project);
    Ok(ProjectEnvelope {
        project_dir: dir,
        project,
        warnings,
    })
}

#[tauri::command]
fn create_new_project(
    state: State<'_, AppState>,
    name: String,
    view_mode: ViewMode,
    target_dir: Option<String>,
) -> Result<ProjectEnvelope, String> {
    let project = create_starter_project(&name, view_mode);
    let dir = match target_dir.filter(|s| !s.trim().is_empty()) {
        Some(custom) => PathBuf::from(custom),
        None => {
            let slug: String = name
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
                .collect();
            let slug = slug.trim_matches('-');
            let folder = if slug.is_empty() { "new-game" } else { slug };
            state.data_dir.join("projects").join(folder)
        }
    };
    save_project(&dir, &project).map_err(|e| e.to_string())?;
    *state.active_project_dir.lock().map_err(|e| e.to_string())? = dir.clone();
    *state.active_project.lock().map_err(|e| e.to_string())? = project.clone();
    let warnings = validate_project(&project);
    Ok(ProjectEnvelope {
        project_dir: dir,
        project,
        warnings,
    })
}

#[tauri::command]
fn open_project_path(state: State<'_, AppState>, path: String) -> Result<ProjectEnvelope, String> {
    let (dir, project) = load_project(&PathBuf::from(path)).map_err(|e| e.to_string())?;
    *state.active_project_dir.lock().map_err(|e| e.to_string())? = dir.clone();
    *state.active_project.lock().map_err(|e| e.to_string())? = project.clone();
    let warnings = validate_project(&project);
    Ok(ProjectEnvelope {
        project_dir: dir,
        project,
        warnings,
    })
}

#[tauri::command]
fn save_active_project(
    state: State<'_, AppState>,
    project: GameProject,
) -> Result<ProjectEnvelope, String> {
    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    save_project(&dir, &project).map_err(|e| e.to_string())?;
    *state.active_project.lock().map_err(|e| e.to_string())? = project.clone();
    let warnings = validate_project(&project);
    Ok(ProjectEnvelope {
        project_dir: dir,
        project,
        warnings,
    })
}

#[tauri::command]
fn list_catalog_assets(
    state: State<'_, AppState>,
    query: Option<String>,
    group: Option<String>,
) -> Result<Vec<CatalogAssetItem>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let all = catalog::assets(&db).map_err(|e| e.to_string())?;
    let q = query.unwrap_or_default().trim().to_ascii_lowercase();
    let g = group.unwrap_or_default();

    let items = all
        .iter()
        .filter(|a| {
            let eff = format!("{:?}", a.custom_group.unwrap_or(a.group));
            let group_ok = g.is_empty() || g == "All" || eff.eq_ignore_ascii_case(&g);
            let query_ok = q.is_empty()
                || a.name.to_ascii_lowercase().contains(&q)
                || a.format.to_ascii_lowercase().contains(&q);
            group_ok && query_ok
        })
        .take(500)
        .map(to_catalog_item)
        .collect();
    Ok(items)
}

#[derive(Clone, Debug, Serialize)]
pub struct InstalledGameDto {
    pub name: String,
    pub launcher: String,
    pub install_dir: String,
}

#[tauri::command]
fn scan_asset_sources(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> Result<ScanReport, String> {
    let roots: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let control = Control::default();
    let summary = jobs::execute(&db, &Job::Scan { roots }, &control, |_| {})
        .map_err(|e| e.to_string())?;
    Ok(ScanReport {
        added_or_updated: summary.progress.done,
        warnings: summary.log,
    })
}

#[tauri::command]
fn discover_installed_games() -> Vec<InstalledGameDto> {
    installed_games::discover()
        .games
        .into_iter()
        .map(|g| InstalledGameDto {
            name: g.name,
            launcher: format!("{:?}", g.launcher),
            install_dir: g.directory.display().to_string(),
        })
        .collect()
}

#[tauri::command]
fn preview_catalog_asset(
    state: State<'_, AppState>,
    asset_id: String,
) -> Result<AssetPreviewResult, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let asset = catalog::assets(&db)
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|a| a.id == asset_id)
        .ok_or_else(|| format!("Không tìm thấy tài nguyên {asset_id}"))?;

    if asset_core::media::is_previewable_image(&asset) {
        let img = asset_core::media::decode(&asset).map_err(|e| e.to_string())?;
        let (w, h) = (img.width(), img.height());
        let mut png = Vec::new();
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        let encoded = base64::engine::general_purpose::STANDARD.encode(&png);
        return Ok(AssetPreviewResult {
            kind: "image".into(),
            data_url: Some(format!("data:image/png;base64,{encoded}")),
            width: Some(w),
            height: Some(h),
            metadata: None,
            message: None,
        });
    }

    if asset_core::model::is_convertible_mesh(&asset)
        || asset.format.eq_ignore_ascii_case("glb")
        || asset.format.eq_ignore_ascii_case("gltf")
    {
        let meta = asset_core::model::inspect(&asset).ok();
        return Ok(AssetPreviewResult {
            kind: "model".into(),
            data_url: None,
            width: None,
            height: None,
            metadata: meta,
            message: Some(
                "Mô hình 3D sẵn sàng đưa vào dự án (cho chế độ 3D) hoặc dựng sprite 4/8/16/32 hướng."
                    .into(),
            ),
        });
    }

    Ok(AssetPreviewResult {
        kind: "info".into(),
        data_url: None,
        width: None,
        height: None,
        metadata: None,
        message: asset.detail.or_else(|| {
            Some(format!(
                "Định dạng {} ({} byte) — có thể nhập nguyên bản vào dự án.",
                asset.format, asset.size
            ))
        }),
    })
}

#[tauri::command]
fn import_catalog_asset_to_project(
    state: State<'_, AppState>,
    asset_id: String,
    custom_name: Option<String>,
) -> Result<ProjectEnvelope, String> {
    let asset = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        catalog::assets(&db)
            .map_err(|e| e.to_string())?
            .into_iter()
            .find(|a| a.id == asset_id)
            .ok_or_else(|| format!("Không tìm thấy tài nguyên {asset_id}"))?
    };

    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let mut project = state.active_project.lock().map_err(|e| e.to_string())?;
    import_asset_from_catalog(&dir, &mut project, &asset, custom_name)
        .map_err(|e| e.to_string())?;
    save_project(&dir, &project).map_err(|e| e.to_string())?;
    let warnings = validate_project(&project);
    Ok(ProjectEnvelope {
        project_dir: dir,
        project: project.clone(),
        warnings,
    })
}

#[tauri::command]
fn render_3d_directional_sprites(
    state: State<'_, AppState>,
    request: Render3dSpriteRequest,
) -> Result<ProjectAssetRef, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let asset = catalog::assets(&db)
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|a| a.id == request.asset_id)
        .ok_or_else(|| format!("Không tìm thấy mô hình {}", request.asset_id))?;

    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let render_dir = dir.join("assets").join("rendered_3d");
    std::fs::create_dir_all(&render_dir).map_err(|e| e.to_string())?;

    let options = SpriteRenderOptions {
        directions: request.directions,
        size: request.frame_size,
        fps: request.fps,
        pitch_degrees: request.pitch_degrees,
        clip: None,
        looped: true,
        anchor_node: None,
    };
    let control = Control::default();
    jobs::execute(
        &db,
        &Job::RenderModelSprites {
            asset: Box::new(asset),
            target: render_dir.clone(),
            options,
            clips: Vec::new(),
        },
        &control,
        |_| {},
    )
    .map_err(|e| e.to_string())?;

    let rendered_png = render_dir.join("Sprite-3D.png");
    let mut project = state.active_project.lock().map_err(|e| e.to_string())?;
    let mut imported =
        import_file_asset(&dir, &mut project, &rendered_png).map_err(|e| e.to_string())?;
    imported.directions = Some(request.directions as u8);
    if let Some(last) = project.assets.last_mut() {
        last.directions = Some(request.directions as u8);
    }
    save_project(&dir, &project).map_err(|e| e.to_string())?;
    Ok(imported)
}

#[tauri::command]
fn read_project_asset_data_url(
    state: State<'_, AppState>,
    relative_path: String,
) -> Result<String, String> {
    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let full = dir.join(&relative_path);
    let bytes = std::fs::read(&full).map_err(|e| e.to_string())?;
    let ext = full
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "glb" => "model/gltf-binary",
        "gltf" => "model/gltf+json",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        _ => "image/png",
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
fn export_game(
    state: State<'_, AppState>,
    target: String,
    output_dir: String,
) -> Result<ExportReport, String> {
    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let project = state
        .active_project
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    save_project(&dir, &project).map_err(|e| e.to_string())?;

    let out = PathBuf::from(output_dir);
    match target.as_str() {
        "web" => export_web_standalone(Some(&dir), &project, &out).map_err(|e| e.to_string()),
        "bevy" => {
            let bin = find_bevy_runtime_binary();
            export_bevy_native_bundle(Some(&dir), &project, &out, bin.as_deref())
                .map_err(|e| e.to_string())
        }
        "godot" => export_godot4_project(Some(&dir), &project, &out).map_err(|e| e.to_string()),
        other => Err(format!("Không hỗ trợ đích xuất '{other}'")),
    }
}

#[tauri::command]
fn launch_bevy_native_playtest(state: State<'_, AppState>) -> Result<BevyLaunchReport, String> {
    let dir = state
        .active_project_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let project = state
        .active_project
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let project_file = save_project(&dir, &project).map_err(|e| e.to_string())?;

    if let Some(bin) = find_bevy_runtime_binary() {
        Command::new(&bin)
            .arg("--project")
            .arg(&project_file)
            .spawn()
            .map_err(|e| format!("Không khởi chạy được Bevy Runtime: {e}"))?;
        Ok(BevyLaunchReport {
            launched: true,
            binary_path: Some(bin),
            message: "Đã mở cửa sổ Bevy Native Runtime cho dự án hiện tại.".into(),
        })
    } else {
        Ok(BevyLaunchReport {
            launched: false,
            binary_path: None,
            message: "Chưa tìm thấy tệp thực thi `bevy-runtime` bên cạnh Studio. Hãy build `cargo build -p bevy-runtime --release --features native-window` để kích hoạt chạy thử cửa sổ Bevy native.".into(),
        })
    }
}

fn find_bevy_runtime_binary() -> Option<PathBuf> {
    let exe_name = if cfg!(windows) {
        "bevy-runtime.exe"
    } else {
        "bevy-runtime"
    };
    let mut candidates = Vec::new();
    if let Ok(cur) = std::env::current_exe() {
        if let Some(parent) = cur.parent() {
            candidates.push(parent.join(exe_name));
            candidates.push(parent.join("runtime").join(exe_name));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("target").join("release").join(exe_name));
        candidates.push(cwd.join("target").join("debug").join(exe_name));
    }
    candidates.into_iter().find(|p| p.is_file())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state =
        AppState::initialize(default_data_dir()).expect("Khởi tạo trạng thái Tru Tiên Game Studio");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            get_active_project,
            create_new_project,
            open_project_path,
            save_active_project,
            list_catalog_assets,
            scan_asset_sources,
            discover_installed_games,
            preview_catalog_asset,
            import_catalog_asset_to_project,
            render_3d_directional_sprites,
            read_project_asset_data_url,
            export_game,
            launch_bevy_native_playtest,
        ])
        .run(tauri::generate_context!())
        .expect("Lỗi chạy Tru Tiên Game Studio");
}
