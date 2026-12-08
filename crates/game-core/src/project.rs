use crate::{ActorDef, DialogueTree, GameMap, ItemDef, QuestDef, SkillDef, TileDef};
use serde::{Deserialize, Serialize};

pub const PROJECT_SCHEMA_VERSION: u32 = 3;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Scene3DSettings {
    pub camera_pitch_deg: f32,
    pub camera_distance: f32,
    pub sun_color: String,
    pub fog_color: String,
    pub fog_density: f32,
    pub ground_tile_height: f32,
}

impl Default for Scene3DSettings {
    fn default() -> Self {
        Self {
            camera_pitch_deg: 46.0,
            camera_distance: 13.5,
            sun_color: "#fff3d6".into(),
            fog_color: "#111b19".into(),
            fog_density: 0.024,
            ground_tile_height: 0.35,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ViewMode {
    TopDown2D,
    Isometric25D,
    Scene3D,
}

impl ViewMode {
    pub fn label(self) -> &'static str {
        match self {
            Self::TopDown2D => "2D Từ trên xuống",
            Self::Isometric25D => "2.5D Isometric / Y-Sort",
            Self::Scene3D => "3D (Giai đoạn 3)",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProjectAssetKind {
    SpriteSheet,
    Image,
    Tileset,
    Model3D,
    Audio,
    Data,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ProjectAssetRef {
    pub id: String,
    pub name: String,
    pub kind: ProjectAssetKind,
    /// Relative path inside the project folder, e.g. `assets/sprites/hero.png`.
    pub relative_path: String,
    /// Optional ID linking back to `asset-core` SQLite catalog.
    pub source_asset_id: Option<String>,
    pub sha256: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub directions: Option<u8>,
    pub columns: Option<u32>,
    pub rows: Option<u32>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ProjectSettings {
    pub window_width: u32,
    pub window_height: u32,
    pub target_fps: u32,
    pub pixel_art: bool,
    pub enable_y_sort: bool,
}

impl Default for ProjectSettings {
    fn default() -> Self {
        Self {
            window_width: 1280,
            window_height: 720,
            target_fps: 60,
            pixel_art: true,
            enable_y_sort: true,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct GameProject {
    pub schema_version: u32,
    pub id: String,
    pub name: String,
    pub author: String,
    pub view_mode: ViewMode,
    pub start_map_id: String,
    pub player_actor_id: String,
    pub tile_size: u32,
    pub iso_tile_width: u32,
    pub iso_tile_height: u32,
    pub settings: ProjectSettings,
    #[serde(default)]
    pub scene_3d: Scene3DSettings,
    pub assets: Vec<ProjectAssetRef>,
    pub tile_palette: Vec<TileDef>,
    pub actors: Vec<ActorDef>,
    pub skills: Vec<SkillDef>,
    #[serde(default)]
    pub items: Vec<ItemDef>,
    #[serde(default)]
    pub quests: Vec<QuestDef>,
    #[serde(default)]
    pub dialogues: Vec<DialogueTree>,
    pub maps: Vec<GameMap>,
}
