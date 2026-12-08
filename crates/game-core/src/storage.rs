use crate::{GameProject, ProjectAssetKind, ProjectAssetRef};
use anyhow::{bail, Context, Result};
use asset_core::catalog::{Asset, Group};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

pub const PROJECT_FILE: &str = "project.json";

/// Saves `project.json` atomically inside `project_dir`.
pub fn save_project(project_dir: &Path, project: &GameProject) -> Result<PathBuf> {
    fs::create_dir_all(project_dir)
        .with_context(|| format!("Không tạo được thư mục dự án {}", project_dir.display()))?;
    fs::create_dir_all(project_dir.join("assets"))?;

    let target = project_dir.join(PROJECT_FILE);
    let tmp = project_dir.join(".project.json.tmp");
    let json = serde_json::to_string_pretty(project)?;
    fs::write(&tmp, json)?;
    fs::rename(&tmp, &target)?;
    Ok(target)
}

/// Loads `project.json` from either a project directory or a direct path to `project.json`.
pub fn load_project(path: &Path) -> Result<(PathBuf, GameProject)> {
    let (project_dir, file) = if path.is_dir() {
        (path.to_path_buf(), path.join(PROJECT_FILE))
    } else {
        let dir = path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        (dir, path.to_path_buf())
    };
    let text = fs::read_to_string(&file)
        .with_context(|| format!("Không đọc được tệp dự án {}", file.display()))?;
    let project: GameProject = serde_json::from_str(&text)
        .with_context(|| format!("Dữ liệu dự án không hợp lệ: {}", file.display()))?;
    Ok((project_dir, project))
}

/// Imports an asset from `asset-core`'s catalog into `project_dir/assets/`, converting it
/// into a standard runtime format (PNG for images/textures, GLB for 3D meshes, WAV/raw for audio).
pub fn import_asset_from_catalog(
    project_dir: &Path,
    project: &mut GameProject,
    asset: &Asset,
    custom_name: Option<String>,
) -> Result<ProjectAssetRef> {
    let base_name = sanitize_stem(custom_name.as_deref().unwrap_or(&asset.name));
    let id = unique_asset_id(project, &base_name);

    let (kind, subfolder, ext, bytes, width, height) =
        if asset_core::media::is_previewable_image(asset) {
            let img = asset_core::media::decode(asset)
                .with_context(|| format!("Không giải mã được ảnh {}", asset.name))?;
            let (w, h) = (img.width(), img.height());
            let mut png = Vec::new();
            image::DynamicImage::ImageRgba8(img)
                .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)?;
            let kind = match asset.custom_group.unwrap_or(asset.group) {
                Group::Character | Group::Monster | Group::Boss | Group::Animation => {
                    ProjectAssetKind::SpriteSheet
                }
                Group::Map => ProjectAssetKind::Tileset,
                _ => ProjectAssetKind::Image,
            };
            (kind, "images", "png", png, Some(w), Some(h))
        } else if asset_core::model::is_convertible_mesh(asset) {
            let glb = asset_core::model::mesh_glb(asset)
                .with_context(|| format!("Không chuyển được mô hình 3D {}", asset.name))?;
            (ProjectAssetKind::Model3D, "models", "glb", glb, None, None)
        } else if asset.format.eq_ignore_ascii_case("glb") || asset.format.eq_ignore_ascii_case("gltf") {
            let raw = asset_core::source::bytes(asset, 128 * 1024 * 1024)?;
            let ext = if asset.format.eq_ignore_ascii_case("gltf") {
                "gltf"
            } else {
                "glb"
            };
            (ProjectAssetKind::Model3D, "models", ext, raw, None, None)
        } else {
            let raw = asset_core::source::bytes(asset, 64 * 1024 * 1024)?;
            let ext = if asset.format.is_empty() {
                "bin"
            } else {
                asset.format.as_str()
            };
            let kind = match asset.custom_group.unwrap_or(asset.group) {
                Group::Audio => ProjectAssetKind::Audio,
                _ => ProjectAssetKind::Data,
            };
            let folder = if kind == ProjectAssetKind::Audio {
                "audio"
            } else {
                "data"
            };
            (kind, folder, ext, raw, None, None)
        };

    let rel_path = format!("assets/{subfolder}/{id}.{ext}");
    let full_path = project_dir.join(&rel_path);
    if let Some(parent) = full_path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(&full_path, &bytes)?;

    let sha256 = sha256_hex(&bytes);
    let asset_ref = ProjectAssetRef {
        id,
        name: custom_name.unwrap_or_else(|| asset.name.clone()),
        kind,
        relative_path: rel_path,
        source_asset_id: Some(asset.id.clone()),
        sha256,
        width,
        height,
        directions: None,
        columns: None,
        rows: None,
    };
    project.assets.push(asset_ref.clone());
    Ok(asset_ref)
}

/// Imports a standalone local file directly into the game project.
pub fn import_file_asset(
    project_dir: &Path,
    project: &mut GameProject,
    file_path: &Path,
) -> Result<ProjectAssetRef> {
    if !file_path.is_file() {
        bail!("Không tìm thấy tệp {}", file_path.display());
    }
    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("bin")
        .to_ascii_lowercase();
    let stem = file_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("asset");
    let id = unique_asset_id(project, &sanitize_stem(stem));
    let bytes = fs::read(file_path)?;

    let (kind, subfolder, width, height) = match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" => {
            let dims = image::image_dimensions(file_path).ok();
            (
                ProjectAssetKind::SpriteSheet,
                "images",
                dims.map(|d| d.0),
                dims.map(|d| d.1),
            )
        }
        "glb" | "gltf" => (ProjectAssetKind::Model3D, "models", None, None),
        "wav" | "ogg" | "mp3" | "flac" => (ProjectAssetKind::Audio, "audio", None, None),
        _ => (ProjectAssetKind::Data, "data", None, None),
    };

    let rel_path = format!("assets/{subfolder}/{id}.{ext}");
    let full_path = project_dir.join(&rel_path);
    if let Some(parent) = full_path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(&full_path, &bytes)?;

    let asset_ref = ProjectAssetRef {
        id,
        name: file_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(stem)
            .to_string(),
        kind,
        relative_path: rel_path,
        source_asset_id: None,
        sha256: sha256_hex(&bytes),
        width,
        height,
        directions: None,
        columns: None,
        rows: None,
    };
    project.assets.push(asset_ref.clone());
    Ok(asset_ref)
}

/// Validates cross-references across maps, actors, portals, and layers.
pub fn validate_project(project: &GameProject) -> Vec<String> {
    let mut warnings = Vec::new();
    let map_ids: HashSet<&str> = project.maps.iter().map(|m| m.id.as_str()).collect();
    let actor_ids: HashSet<&str> = project.actors.iter().map(|a| a.id.as_str()).collect();
    let asset_ids: HashSet<&str> = project.assets.iter().map(|a| a.id.as_str()).collect();

    if !map_ids.contains(project.start_map_id.as_str()) {
        warnings.push(format!(
            "Bản đồ khởi đầu '{}' không tồn tại trong danh sách bản đồ.",
            project.start_map_id
        ));
    }
    if !actor_ids.contains(project.player_actor_id.as_str()) {
        warnings.push(format!(
            "Nhân vật người chơi '{}' không tồn tại.",
            project.player_actor_id
        ));
    }
    for actor in &project.actors {
        if let Some(aid) = &actor.sprite.asset_id {
            if !asset_ids.contains(aid.as_str()) {
                warnings.push(format!(
                    "Nhân vật '{}' tham chiếu sprite '{}' chưa có trong dự án.",
                    actor.name, aid
                ));
            }
        }
    }
    let dialogue_ids: HashSet<&str> = project.dialogues.iter().map(|d| d.id.as_str()).collect();
    let item_ids: HashSet<&str> = project.items.iter().map(|i| i.id.as_str()).collect();

    for quest in &project.quests {
        if let Some(item_id) = &quest.reward_item_id {
            if !item_ids.contains(item_id.as_str()) {
                warnings.push(format!(
                    "Nhiệm vụ '{}' thưởng vật phẩm '{}' không tồn tại.",
                    quest.title, item_id
                ));
            }
        }
    }
    for map in &project.maps {
        let expected = (map.width * map.height) as usize;
        for layer in &map.layers {
            if layer.cells.len() != expected {
                warnings.push(format!(
                    "Lớp '{}' của bản đồ '{}' có {} ô (cần {} ô).",
                    layer.name,
                    map.name,
                    layer.cells.len(),
                    expected
                ));
            }
        }
        for ent in &map.entities {
            if !actor_ids.contains(ent.actor_id.as_str()) {
                warnings.push(format!(
                    "Thực thể '{}' trên '{}' dùng actor_id '{}' không tồn tại.",
                    ent.name, map.name, ent.actor_id
                ));
            }
            if let Some(dt_id) = &ent.dialogue_tree_id {
                if !dialogue_ids.contains(dt_id.as_str()) {
                    warnings.push(format!(
                        "Thực thể '{}' tham chiếu cây hội thoại '{}' không tồn tại.",
                        ent.name, dt_id
                    ));
                }
            }
        }
        for portal in &map.portals {
            if !map_ids.contains(portal.target_map_id.as_str()) {
                warnings.push(format!(
                    "Cổng '{}' trên '{}' trỏ tới bản đồ '{}' không tồn tại.",
                    portal.name, map.name, portal.target_map_id
                ));
            }
        }
    }
    warnings
}

fn sanitize_stem(raw: &str) -> String {
    let mut out = String::new();
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else if (ch == '_' || ch == '-' || ch == ' ') && !out.ends_with('_') {
            out.push('_');
        }
    }
    let trimmed = out.trim_matches('_');
    if trimmed.is_empty() {
        "asset".to_string()
    } else {
        trimmed.chars().take(36).collect()
    }
}

fn unique_asset_id(project: &GameProject, base: &str) -> String {
    let existing: HashSet<&str> = project.assets.iter().map(|a| a.id.as_str()).collect();
    if !existing.contains(base) {
        return base.to_string();
    }
    for i in 2..10_000 {
        let candidate = format!("{base}_{i}");
        if !existing.contains(candidate.as_str()) {
            return candidate;
        }
    }
    format!("{base}_extra")
}

fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut s = String::with_capacity(64);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut s, "{b:02x}");
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{create_starter_project, ViewMode};
    use tempfile::tempdir;

    #[test]
    fn starter_project_saves_loads_and_validates_cleanly() {
        let dir = tempdir().unwrap();
        let project = create_starter_project("Kiếm Hiệp Demo", ViewMode::Isometric25D);
        assert!(validate_project(&project).is_empty());

        save_project(dir.path(), &project).unwrap();
        let (_, loaded) = load_project(dir.path()).unwrap();
        assert_eq!(loaded.name, "Kiếm Hiệp Demo");
        assert_eq!(loaded.view_mode, ViewMode::Isometric25D);
        assert_eq!(loaded.maps.len(), 2);
        assert_eq!(loaded.actors.len(), 4);
    }

    #[test]
    fn imports_png_via_asset_core_into_project() {
        let dir = tempdir().unwrap();
        let src_png = dir.path().join("hero_sheet.png");
        let img = image::RgbaImage::from_pixel(64, 64, image::Rgba([46, 168, 156, 255]));
        img.save(&src_png).unwrap();

        let size = fs::metadata(&src_png).unwrap().len();
        let asset = Asset {
            id: "test_png_1".into(),
            name: "hero_sheet.png".into(),
            group: Group::Image,
            format: "png".into(),
            origin: asset_core::catalog::Origin::File(src_png),
            size,
            modified_ns: None,
            detail: None,
            favorite: false,
            custom_group: Some(Group::Character),
            sha256: None,
        };

        let proj_dir = dir.path().join("my_game");
        let mut project = create_starter_project("Import Test", ViewMode::TopDown2D);
        let imported = import_asset_from_catalog(&proj_dir, &mut project, &asset, None).unwrap();

        assert_eq!(imported.kind, ProjectAssetKind::SpriteSheet);
        assert_eq!(imported.width, Some(64));
        assert_eq!(imported.height, Some(64));
        assert!(proj_dir.join(&imported.relative_path).is_file());
    }
}
