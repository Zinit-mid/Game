use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActorRole {
    Player,
    Npc,
    Monster,
    Boss,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ActorStats {
    pub max_hp: i32,
    pub max_mp: i32,
    pub attack: i32,
    pub defense: i32,
    pub move_speed: f32,
    pub attack_range: f32,
    pub attack_cooldown: f32,
    pub exp_reward: i32,
}

impl Default for ActorStats {
    fn default() -> Self {
        Self {
            max_hp: 100,
            max_mp: 50,
            attack: 16,
            defense: 6,
            move_speed: 3.6,
            attack_range: 1.5,
            attack_cooldown: 0.65,
            exp_reward: 25,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DirectionalSpriteConfig {
    /// Reference to `ProjectAssetRef.id` (PNG sprite sheet, e.g. 4/8/16/32 directions from asset-core).
    pub asset_id: Option<String>,
    /// Supported direction count: 1, 4, 8, 16 or 32.
    pub directions: u8,
    pub columns: u32,
    pub rows: u32,
    pub fps: f32,
    /// Inclusive 0-based frame range [start, end] per direction row or strip.
    pub idle_frames: [u32; 2],
    pub walk_frames: [u32; 2],
    pub attack_frames: [u32; 2],
    /// Vertical anchor ratio (0.9 = near bottom feet, ideal for 2.5D Y-sort).
    pub pivot_y: f32,
    pub scale: f32,
}

impl Default for DirectionalSpriteConfig {
    fn default() -> Self {
        Self {
            asset_id: None,
            directions: 8,
            columns: 4,
            rows: 8,
            fps: 8.0,
            idle_frames: [0, 0],
            walk_frames: [0, 3],
            attack_frames: [0, 3],
            pivot_y: 0.9,
            scale: 1.0,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ActorDef {
    pub id: String,
    pub name: String,
    pub role: ActorRole,
    pub color: String,
    pub accent_color: String,
    pub stats: ActorStats,
    pub sprite: DirectionalSpriteConfig,
    /// Reserved for Phase 3 (3D mode): GLB/glTF model asset inside project.
    pub model_3d_asset_id: Option<String>,
    pub skill_ids: Vec<String>,
    pub default_dialogue: Vec<String>,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkillKind {
    #[default]
    Melee,
    Projectile,
    Area,
    Heal,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SkillDef {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub kind: SkillKind,
    pub mp_cost: i32,
    pub damage_multiplier: f32,
    pub range: f32,
    pub cooldown: f32,
    pub color: String,
    pub effect_asset_id: Option<String>,
    #[serde(default)]
    pub sound_asset_id: Option<String>,
    pub description: String,
}
