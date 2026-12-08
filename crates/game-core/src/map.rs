use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TileKind {
    Ground,
    Water,
    Wall,
    Prop,
    Bridge,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TileDef {
    pub id: u16,
    pub name: String,
    pub kind: TileKind,
    pub color: String,
    pub accent_color: String,
    pub solid: bool,
    /// Visual elevation used in 2.5D Isometric projection and future 3D mode.
    pub elevation: f32,
    pub asset_id: Option<String>,
    pub tile_col: u32,
    pub tile_row: u32,
    #[serde(default = "default_tile_src_size")]
    pub tile_src_size: u32,
}

fn default_tile_src_size() -> u32 {
    32
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LayerKind {
    Ground,
    Decor,
    Collision,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TileLayer {
    pub id: String,
    pub name: String,
    pub kind: LayerKind,
    pub visible: bool,
    /// Row-major grid of length `width * height`. `0` means empty.
    pub cells: Vec<u16>,
}

impl TileLayer {
    pub fn empty(id: impl Into<String>, name: impl Into<String>, kind: LayerKind, width: u32, height: u32) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            kind,
            visible: true,
            cells: vec![0; (width * height) as usize],
        }
    }

    pub fn get(&self, width: u32, x: u32, y: u32) -> u16 {
        self.cells
            .get((y * width + x) as usize)
            .copied()
            .unwrap_or(0)
    }

    pub fn set(&mut self, width: u32, x: u32, y: u32, tile_id: u16) {
        if let Some(cell) = self.cells.get_mut((y * width + x) as usize) {
            *cell = tile_id;
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EntityPlacement {
    pub id: String,
    pub actor_id: String,
    pub name: String,
    pub x: f32,
    pub y: f32,
    /// Reserved for 2.5D elevation / Phase 3 3D vertical coordinate.
    pub z: f32,
    #[serde(default = "default_model_scale")]
    pub model_scale: f32,
    #[serde(default)]
    pub model_rotation_y: f32,
    pub facing: u8,
    pub patrol_radius: f32,
    pub dialogue: Vec<String>,
    #[serde(default)]
    pub dialogue_tree_id: Option<String>,
    pub respawn_seconds: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Portal {
    pub id: String,
    pub name: String,
    pub x: u32,
    pub y: u32,
    pub target_map_id: String,
    pub target_x: f32,
    pub target_y: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct GameMap {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub ambient_color: String,
    #[serde(default)]
    pub bgm_asset_id: Option<String>,
    pub layers: Vec<TileLayer>,
    pub entities: Vec<EntityPlacement>,
    pub portals: Vec<Portal>,
    pub spawn_x: f32,
    pub spawn_y: f32,
}

fn default_model_scale() -> f32 {
    1.0
}
