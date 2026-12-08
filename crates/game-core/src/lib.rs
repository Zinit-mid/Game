pub mod actor;
pub mod map;
pub mod project;
pub mod rpg;
pub mod storage;
pub mod template;

pub use actor::{ActorDef, ActorRole, ActorStats, DirectionalSpriteConfig, SkillDef, SkillKind};
pub use map::{EntityPlacement, GameMap, LayerKind, Portal, TileDef, TileKind, TileLayer};
pub use project::{
    GameProject, ProjectAssetKind, ProjectAssetRef, ProjectSettings, Scene3DSettings, ViewMode,
    PROJECT_SCHEMA_VERSION,
};
pub use rpg::{
    DialogueChoice, DialogueNode, DialogueTree, ItemDef, ItemKind, QuestDef, QuestObjectiveKind,
};
pub use storage::{
    import_asset_from_catalog, import_file_asset, load_project, save_project, validate_project,
};
pub use template::create_starter_project;
