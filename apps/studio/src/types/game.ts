export type ViewMode = "top_down2_d" | "isometric25_d" | "scene3_d";

export type ProjectAssetKind =
  | "sprite_sheet"
  | "image"
  | "tileset"
  | "model3_d"
  | "audio"
  | "data";

export interface ProjectAssetRef {
  id: string;
  name: string;
  kind: ProjectAssetKind;
  relative_path: string;
  source_asset_id: string | null;
  sha256: string;
  width: number | null;
  height: number | null;
  directions: number | null;
  columns: number | null;
  rows: number | null;
}

export interface Scene3DSettings {
  camera_pitch_deg: number;
  camera_distance: number;
  sun_color: string;
  fog_color: string;
  fog_density: number;
  ground_tile_height: number;
}

export interface ProjectSettings {
  window_width: number;
  window_height: number;
  target_fps: number;
  pixel_art: boolean;
  enable_y_sort: boolean;
}

export type TileKind = "ground" | "water" | "wall" | "prop" | "bridge";

export interface TileDef {
  id: number;
  name: string;
  kind: TileKind;
  color: string;
  accent_color: string;
  solid: boolean;
  elevation: number;
  asset_id: string | null;
  tile_col: number;
  tile_row: number;
  tile_src_size: number;
}

export type LayerKind = "ground" | "decor" | "collision";

export interface TileLayer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  cells: number[];
}

export interface EntityPlacement {
  id: string;
  actor_id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  model_scale: number;
  model_rotation_y: number;
  facing: number;
  patrol_radius: number;
  dialogue: string[];
  dialogue_tree_id: string | null;
  respawn_seconds: number;
}

export interface Portal {
  id: string;
  name: string;
  x: number;
  y: number;
  target_map_id: string;
  target_x: number;
  target_y: number;
}

export interface GameMap {
  id: string;
  name: string;
  width: number;
  height: number;
  ambient_color: string;
  bgm_asset_id: string | null;
  layers: TileLayer[];
  entities: EntityPlacement[];
  portals: Portal[];
  spawn_x: number;
  spawn_y: number;
}

export type ActorRole = "player" | "npc" | "monster" | "boss";

export interface ActorStats {
  max_hp: number;
  max_mp: number;
  attack: number;
  defense: number;
  move_speed: number;
  attack_range: number;
  attack_cooldown: number;
  exp_reward: number;
}

export interface DirectionalSpriteConfig {
  asset_id: string | null;
  directions: number;
  columns: number;
  rows: number;
  fps: number;
  idle_frames: [number, number];
  walk_frames: [number, number];
  attack_frames: [number, number];
  pivot_y: number;
  scale: number;
}

export interface ActorDef {
  id: string;
  name: string;
  role: ActorRole;
  color: string;
  accent_color: string;
  stats: ActorStats;
  sprite: DirectionalSpriteConfig;
  model_3d_asset_id: string | null;
  skill_ids: string[];
  default_dialogue: string[];
}

export type SkillKind = "melee" | "projectile" | "area" | "heal";

export interface SkillDef {
  id: string;
  name: string;
  kind: SkillKind;
  mp_cost: number;
  damage_multiplier: number;
  range: number;
  cooldown: number;
  color: string;
  effect_asset_id: string | null;
  sound_asset_id: string | null;
  description: string;
}

export type ItemKind = "consumable" | "weapon" | "armor" | "quest_item";

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  hp_restore: number;
  mp_restore: number;
  attack_bonus: number;
  defense_bonus: number;
  price: number;
  color: string;
  icon_asset_id: string | null;
  description: string;
}

export type QuestObjectiveKind = "kill_actor" | "talk_to_actor" | "collect_item";

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  giver_actor_id: string | null;
  objective_kind: QuestObjectiveKind;
  target_id: string;
  target_count: number;
  reward_exp: number;
  reward_item_id: string | null;
}

export interface DialogueChoice {
  label: string;
  next_node_id: string | null;
  grant_quest_id: string | null;
  give_item_id: string | null;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  text: string;
  choices: DialogueChoice[];
}

export interface DialogueTree {
  id: string;
  name: string;
  start_node_id: string;
  nodes: DialogueNode[];
}

export interface GameProject {
  schema_version: number;
  id: string;
  name: string;
  author: string;
  view_mode: ViewMode;
  start_map_id: string;
  player_actor_id: string;
  tile_size: number;
  iso_tile_width: number;
  iso_tile_height: number;
  settings: ProjectSettings;
  scene_3d: Scene3DSettings;
  assets: ProjectAssetRef[];
  tile_palette: TileDef[];
  actors: ActorDef[];
  skills: SkillDef[];
  items: ItemDef[];
  quests: QuestDef[];
  dialogues: DialogueTree[];
  maps: GameMap[];
}

export interface ProjectEnvelope {
  project_dir: string;
  project: GameProject;
  warnings: string[];
}

export interface CatalogAssetItem {
  id: string;
  name: string;
  group: string;
  group_label: string;
  format: string;
  origin_display: string;
  size: number;
  favorite: boolean;
  previewable_image: boolean;
  convertible_model: boolean;
  is_audio: boolean;
  detail: string | null;
}

export interface AssetPreviewResult {
  kind: "image" | "model" | "info";
  data_url: string | null;
  width: number | null;
  height: number | null;
  metadata: Record<string, unknown> | null;
  message: string | null;
}

export interface InstalledGameInfo {
  name: string;
  launcher: string;
  install_dir: string;
}

export interface ExportReport {
  target: string;
  output_dir: string;
  entry_file: string;
  copied_assets: number;
  notes: string[];
}

export interface BevyLaunchReport {
  launched: boolean;
  binary_path: string | null;
  message: string;
}
