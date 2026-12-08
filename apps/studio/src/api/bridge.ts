import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AssetPreviewResult,
  BevyLaunchReport,
  CatalogAssetItem,
  ExportReport,
  GameProject,
  InstalledGameInfo,
  ProjectAssetRef,
  ProjectEnvelope,
  ViewMode,
} from "../types/game";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

const webAssetUrls = new Map<string, string>();
let webCatalog: CatalogAssetItem[] = [
  {
    id: "demo_hero_sheet",
    name: "de_tu_thanh_van_8huong.png",
    group: "Character",
    group_label: "Nhân vật và NPC",
    format: "png",
    origin_display: "TruTienDemo (Mẫu tích hợp) → sprites/de_tu_thanh_van_8huong.png",
    size: 48120,
    favorite: true,
    previewable_image: true,
    convertible_model: false,
    is_audio: false,
    detail: "Sprite sheet 8 hướng × 4 khung (sẵn sàng cho 2D & 2.5D)",
  },
  {
    id: "demo_boss_glb",
    name: "yeu_lang_vuong.glb",
    group: "Boss",
    group_label: "Boss",
    format: "glb",
    origin_display: "TruTienDemo (Mẫu tích hợp) → models/yeu_lang_vuong.glb",
    size: 1843200,
    favorite: true,
    previewable_image: false,
    convertible_model: true,
    is_audio: false,
    detail: "Mô hình glTF 2.0 có xương & 4 clip chuyển động (Idle, Run, Bite, Howl)",
  },
  {
    id: "demo_forest_tiles",
    name: "thanh_van_tileset.ctex",
    group: "Map",
    group_label: "Bản đồ và môi trường",
    format: "ctex",
    origin_display: "Godot PCK → res://maps/thanh_van_tileset.ctex",
    size: 294400,
    favorite: false,
    previewable_image: true,
    convertible_model: false,
    is_audio: false,
    detail: "Tileset 8 ô 32×32 px giải mã sang PNG tự động bởi asset-core",
  },
  {
    id: "demo_sword_sfx",
    name: "kiem_khi_slash.wav",
    group: "Audio",
    group_label: "Âm thanh",
    format: "wav",
    origin_display: "UnityFS → AudioClip/kiem_khi_slash.wav",
    size: 92400,
    favorite: false,
    previewable_image: false,
    convertible_model: false,
    is_audio: true,
    detail: "Hiệu ứng âm thanh PCM 16-bit",
  },
];

function buildProceduralSpriteDataUrl(
  primaryColor: string,
  accentColor: string,
  directions = 8,
  cols = 4
): string {
  const cell = 48;
  const canvas = document.createElement("canvas");
  canvas.width = cell * cols;
  canvas.height = cell * directions;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  for (let row = 0; row < directions; row++) {
    const angle = (row / directions) * Math.PI * 2;
    for (let col = 0; col < cols; col++) {
      const cx = col * cell + cell * 0.5;
      const cy = row * cell + cell * 0.58;
      const bob = Math.sin((col / cols) * Math.PI * 2) * 2.5;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.arc(cx, cy - 4 + bob, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      const fx = cx + Math.cos(angle) * 14;
      const fy = cy - 4 + bob + Math.sin(angle) * 10;
      ctx.strokeStyle = "#f2c76e";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4 + bob);
      ctx.lineTo(fx, fy);
      ctx.stroke();
    }
  }
  return canvas.toDataURL("image/png");
}

/** Generates a crisp 8-tile (256x32) pixel-art tileset PNG so real textured tiles work immediately. */
export function buildProceduralTilesetDataUrl(): string {
  const s = 32;
  const canvas = document.createElement("canvas");
  canvas.width = s * 8;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const drawTile = (col: number, fn: (ox: number) => void) => fn(col * s);

  // 0: Grass
  drawTile(0, (ox) => {
    ctx.fillStyle = "#3a6446";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#4d7e58";
    for (let i = 0; i < 12; i++) ctx.fillRect(ox + ((i * 7) % 28), (i * 11) % 28, 3, 2);
    ctx.fillStyle = "#2d5137";
    for (let i = 0; i < 8; i++) ctx.fillRect(ox + ((i * 9 + 3) % 28), (i * 5 + 4) % 28, 2, 3);
  });
  // 1: Stone path
  drawTile(1, (ox) => {
    ctx.fillStyle = "#7f7565";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#9d9280";
    ctx.fillRect(ox + 2, 2, 12, 12);
    ctx.fillRect(ox + 17, 3, 13, 11);
    ctx.fillRect(ox + 3, 17, 14, 12);
    ctx.fillRect(ox + 19, 17, 11, 12);
  });
  // 2: River water
  drawTile(2, (ox) => {
    ctx.fillStyle = "#256684";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#4ea2c4";
    ctx.fillRect(ox + 4, 7, 12, 2);
    ctx.fillRect(ox + 14, 16, 13, 2);
    ctx.fillRect(ox + 6, 25, 11, 2);
  });
  // 3: Wooden bridge
  drawTile(3, (ox) => {
    ctx.fillStyle = "#865834";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#a87246";
    for (let x = 2; x < s; x += 6) ctx.fillRect(ox + x, 2, 4, s - 4);
    ctx.fillStyle = "#5b3a21";
    ctx.fillRect(ox, 0, s, 3);
    ctx.fillRect(ox, s - 3, s, 3);
  });
  // 4: Ancient stone wall
  drawTile(4, (ox) => {
    ctx.fillStyle = "#484e5c";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#666e80";
    ctx.fillRect(ox + 1, 1, 14, 9);
    ctx.fillRect(ox + 17, 1, 14, 9);
    ctx.fillRect(ox + 8, 12, 16, 9);
    ctx.fillRect(ox + 2, 23, 13, 8);
    ctx.fillRect(ox + 17, 23, 13, 8);
  });
  // 5: Pine tree canopy
  drawTile(5, (ox) => {
    ctx.fillStyle = "#1d3d2c";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#2d5f44";
    ctx.beginPath();
    ctx.arc(ox + 16, 16, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#407d5b";
    ctx.beginPath();
    ctx.arc(ox + 13, 12, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  // 6: Dark forest earth
  drawTile(6, (ox) => {
    ctx.fillStyle = "#363f34";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#485445";
    for (let i = 0; i < 10; i++) ctx.fillRect(ox + ((i * 11) % 28), (i * 7 + 2) % 28, 3, 2);
  });
  // 7: Jade spirit crystal rock
  drawTile(7, (ox) => {
    ctx.fillStyle = "#245753";
    ctx.fillRect(ox, 0, s, s);
    ctx.fillStyle = "#43b4a5";
    ctx.beginPath();
    ctx.moveTo(ox + 16, 3);
    ctx.lineTo(ox + 27, 16);
    ctx.lineTo(ox + 16, 29);
    ctx.lineTo(ox + 5, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#9ef5e8";
    ctx.fillRect(ox + 14, 10, 4, 12);
  });

  return canvas.toDataURL("image/png");
}

function buildDemoProject(): GameProject {
  const mkCells = (w: number, h: number, fn: (x: number, y: number) => number) => {
    const arr = new Array<number>(w * h).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) arr[y * w + x] = fn(x, y);
    }
    return arr;
  };

  // Pre-register a real procedural tileset so users can see textured tiles right away!
  const tilesetPath = "assets/images/thanh_van_tileset.png";
  if (typeof document !== "undefined" && !webAssetUrls.has(tilesetPath)) {
    webAssetUrls.set(tilesetPath, buildProceduralTilesetDataUrl());
  }

  return {
    schema_version: 3,
    id: "proj_thanh_van_demo",
    name: "Tru Tiên Khởi Nguyên",
    author: "Game Studio",
    view_mode: "isometric25_d",
    start_map_id: "map_village",
    player_actor_id: "actor_hero",
    tile_size: 48,
    iso_tile_width: 68,
    iso_tile_height: 34,
    settings: {
      window_width: 1280,
      window_height: 720,
      target_fps: 60,
      pixel_art: true,
      enable_y_sort: true,
    },
    scene_3d: {
      camera_pitch_deg: 46,
      camera_distance: 13.5,
      sun_color: "#fff3d6",
      fog_color: "#111b19",
      fog_density: 0.024,
      ground_tile_height: 0.35,
    },
    assets: [
      {
        id: "asset_starter_tileset",
        name: "thanh_van_tileset.png",
        kind: "tileset",
        relative_path: tilesetPath,
        source_asset_id: "demo_forest_tiles",
        sha256: "starter-tileset",
        width: 256,
        height: 32,
        directions: null,
        columns: 8,
        rows: 1,
      },
    ],
    tile_palette: [
      { id: 1, name: "Cỏ Thanh Vân", kind: "ground", color: "#3f6a4b", accent_color: "#4e7f5a", solid: false, elevation: 0, asset_id: "asset_starter_tileset", tile_col: 0, tile_row: 0, tile_src_size: 32 },
      { id: 2, name: "Đường Đá", kind: "ground", color: "#8a7f6c", accent_color: "#a49883", solid: false, elevation: 0.05, asset_id: "asset_starter_tileset", tile_col: 1, tile_row: 0, tile_src_size: 32 },
      { id: 3, name: "Suối Ngọc", kind: "water", color: "#2b6f8e", accent_color: "#4795b5", solid: true, elevation: -0.2, asset_id: "asset_starter_tileset", tile_col: 2, tile_row: 0, tile_src_size: 32 },
      { id: 4, name: "Cầu Gỗ", kind: "bridge", color: "#91633d", accent_color: "#b07c50", solid: false, elevation: 0.1, asset_id: "asset_starter_tileset", tile_col: 3, tile_row: 0, tile_src_size: 32 },
      { id: 5, name: "Tường Đá Cổ", kind: "wall", color: "#525866", accent_color: "#6b7280", solid: true, elevation: 1.0, asset_id: "asset_starter_tileset", tile_col: 4, tile_row: 0, tile_src_size: 32 },
      { id: 6, name: "Tùng Bách", kind: "prop", color: "#234a36", accent_color: "#33694d", solid: true, elevation: 1.2, asset_id: "asset_starter_tileset", tile_col: 5, tile_row: 0, tile_src_size: 32 },
      { id: 7, name: "Đất Rừng U Minh", kind: "ground", color: "#3e463b", accent_color: "#4f594a", solid: false, elevation: 0, asset_id: "asset_starter_tileset", tile_col: 6, tile_row: 0, tile_src_size: 32 },
      { id: 8, name: "Đá Linh Khí", kind: "prop", color: "#2f7a72", accent_color: "#5bd6c5", solid: true, elevation: 0.9, asset_id: "asset_starter_tileset", tile_col: 7, tile_row: 0, tile_src_size: 32 },
    ],
    skills: [
      { id: "skill_sword_slash", name: "Thanh Vân Trảm", kind: "melee", mp_cost: 0, damage_multiplier: 1.0, range: 1.7, cooldown: 0.45, color: "#e6c36a", effect_asset_id: null, sound_asset_id: null, description: "Đòn kiếm cơ bản chém theo hướng đang nhìn." },
      { id: "skill_spirit_blade", name: "Ngự Kiếm Phi Hành", kind: "projectile", mp_cost: 12, damage_multiplier: 1.8, range: 3.4, cooldown: 1.6, color: "#5bd6c5", effect_asset_id: null, sound_asset_id: null, description: "Phóng kiếm khí tầm xa gây sát thương xuyên thẳng." },
      { id: "skill_jade_barrier", name: "Hồi Nguyên Quyết", kind: "heal", mp_cost: 18, damage_multiplier: 0.35, range: 0, cooldown: 4.2, color: "#69db7c", effect_asset_id: null, sound_asset_id: null, description: "Điều tức hồi 35% sinh lực tức thì." },
      { id: "skill_thunder_nova", name: "Thần Kiếm Ngự Lôi", kind: "area", mp_cost: 24, damage_multiplier: 2.3, range: 2.8, cooldown: 3.8, color: "#f2c14e", effect_asset_id: null, sound_asset_id: null, description: "Triệu hồi lôi kiếm đánh diện rộng quanh thân." },
    ],
    items: [
      { id: "item_hp_pill", name: "Hồi Huyết Đan", kind: "consumable", hp_restore: 65, mp_restore: 0, attack_bonus: 0, defense_bonus: 0, price: 30, color: "#d9584f", icon_asset_id: null, description: "Linh đan hồi ngay 65 HP khi chiến đấu." },
      { id: "item_mp_pill", name: "Tụ Linh Đan", kind: "consumable", hp_restore: 0, mp_restore: 45, attack_bonus: 0, defense_bonus: 0, price: 35, color: "#3b9ab2", icon_asset_id: null, description: "Bổ sung 45 MP để thi triển Ngự Kiếm và Lôi Quyết." },
      { id: "item_thanh_van_sword", name: "Thanh Vân Kiếm", kind: "weapon", hp_restore: 0, mp_restore: 0, attack_bonus: 12, defense_bonus: 2, price: 250, color: "#5bd6c5", icon_asset_id: null, description: "Bảo kiếm Thanh Vân môn, tăng +12 ATK và +2 DEF." },
    ],
    quests: [
      { id: "quest_clear_wolves", title: "Trừ Yêu Rừng U Minh", description: "Tiêu diệt 2 Sói Hoang U Minh quấy phá ngoài rìa thôn.", giver_actor_id: "actor_elder", objective_kind: "kill_actor", target_id: "actor_wolf", target_count: 2, reward_exp: 120, reward_item_id: "item_thanh_van_sword" },
      { id: "quest_slay_boss", title: "Hạ Gục Yêu Lang Vương", description: "Tiến sâu vào Rừng U Minh và đánh bại Yêu Lang Vương.", giver_actor_id: "actor_elder", objective_kind: "kill_actor", target_id: "actor_boss", target_count: 1, reward_exp: 260, reward_item_id: "item_hp_pill" },
    ],
    dialogues: [
      {
        id: "dlg_elder_intro",
        name: "Hội thoại Trưởng Lão Đạo Huyền",
        start_node_id: "node_greet",
        nodes: [
          {
            id: "node_greet",
            speaker: "Trưởng Lão Đạo Huyền",
            text: "Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang dâng cao, sói yêu đã kéo tới gần cầu gỗ.",
            choices: [
              { label: "Nhận nhiệm vụ: Trừ Yêu Rừng U Minh", next_node_id: "node_accept", grant_quest_id: "quest_clear_wolves", give_item_id: "item_hp_pill" },
              { label: "Hỏi cách thi triển kiếm pháp", next_node_id: "node_tips", grant_quest_id: null, give_item_id: null },
              { label: "Xin phép cáo từ", next_node_id: null, grant_quest_id: null, give_item_id: null },
            ],
          },
          {
            id: "node_accept",
            speaker: "Trưởng Lão Đạo Huyền",
            text: "Tốt lắm! Ta tặng con 1 viên Hồi Huyết Đan. Hãy qua cầu gỗ bước vào cổng xanh để sang Rừng U Minh.",
            choices: [{ label: "Đệ tử xin lĩnh mệnh!", next_node_id: null, grant_quest_id: null, give_item_id: null }],
          },
          {
            id: "node_tips",
            speaker: "Trưởng Lão Đạo Huyền",
            text: "WASD di chuyển, Space/J chém thường, K phóng Ngự Kiếm, L Hồi Nguyên Quyết, U tung Ngự Lôi diện rộng, phím 1–3 dùng nhanh đan dược.",
            choices: [
              { label: "Quay lại nhận nhiệm vụ", next_node_id: "node_greet", grant_quest_id: null, give_item_id: null },
              { label: "Đa tạ Trưởng Lão", next_node_id: null, grant_quest_id: null, give_item_id: null },
            ],
          },
        ],
      },
    ],
    actors: [
      {
        id: "actor_hero",
        name: "Đệ Tử Thanh Vân",
        role: "player",
        color: "#2ea89c",
        accent_color: "#e8f6f3",
        stats: { max_hp: 160, max_mp: 90, attack: 24, defense: 8, move_speed: 4.4, attack_range: 1.7, attack_cooldown: 0.45, exp_reward: 0 },
        sprite: { asset_id: null, directions: 8, columns: 4, rows: 8, fps: 8, idle_frames: [0, 0], walk_frames: [0, 3], attack_frames: [0, 3], pivot_y: 0.9, scale: 1 },
        model_3d_asset_id: null,
        skill_ids: ["skill_sword_slash", "skill_spirit_blade", "skill_jade_barrier", "skill_thunder_nova"],
        default_dialogue: [],
      },
      {
        id: "actor_elder",
        name: "Trưởng Lão Đạo Huyền",
        role: "npc",
        color: "#c79a4b",
        accent_color: "#f8ebd2",
        stats: { max_hp: 300, max_mp: 200, attack: 0, defense: 20, move_speed: 0, attack_range: 0, attack_cooldown: 1, exp_reward: 0 },
        sprite: { asset_id: null, directions: 4, columns: 4, rows: 4, fps: 6, idle_frames: [0, 0], walk_frames: [0, 3], attack_frames: [0, 3], pivot_y: 0.9, scale: 1 },
        model_3d_asset_id: null,
        skill_ids: [],
        default_dialogue: ["Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang trỗi dậy."],
      },
      {
        id: "actor_wolf",
        name: "Sói Hoang U Minh",
        role: "monster",
        color: "#a84a42",
        accent_color: "#e2a29b",
        stats: { max_hp: 75, max_mp: 0, attack: 14, defense: 4, move_speed: 2.5, attack_range: 1.3, attack_cooldown: 1.1, exp_reward: 35 },
        sprite: { asset_id: null, directions: 8, columns: 4, rows: 8, fps: 8, idle_frames: [0, 0], walk_frames: [0, 3], attack_frames: [0, 3], pivot_y: 0.9, scale: 1 },
        model_3d_asset_id: null,
        skill_ids: [],
        default_dialogue: [],
      },
      {
        id: "actor_boss",
        name: "Yêu Lang Vương",
        role: "boss",
        color: "#c93b2b",
        accent_color: "#f2c14e",
        stats: { max_hp: 260, max_mp: 60, attack: 26, defense: 9, move_speed: 2.9, attack_range: 1.8, attack_cooldown: 0.95, exp_reward: 180 },
        sprite: { asset_id: null, directions: 8, columns: 4, rows: 8, fps: 8, idle_frames: [0, 0], walk_frames: [0, 3], attack_frames: [0, 3], pivot_y: 0.9, scale: 1.35 },
        model_3d_asset_id: null,
        skill_ids: [],
        default_dialogue: [],
      },
    ],
    maps: [
      {
        id: "map_village",
        name: "Thôn Thanh Vân",
        width: 18,
        height: 14,
        ambient_color: "#15211f",
        bgm_asset_id: null,
        layers: [
          {
            id: "layer_ground",
            name: "Mặt đất",
            kind: "ground",
            visible: true,
            cells: mkCells(18, 14, (x, y) => {
              if (y === 7 && x >= 2 && x <= 16) return x === 11 || x === 12 ? 4 : 2;
              if (x === 5 && y >= 3 && y <= 10) return 2;
              if (x === 11 || x === 12) return 3;
              return 1;
            }),
          },
          {
            id: "layer_decor",
            name: "Cảnh vật & Vật cản",
            kind: "decor",
            visible: true,
            cells: mkCells(18, 14, (x, y) => {
              if (x === 0 || y === 0 || y === 13 || (x === 17 && y !== 7)) {
                return (x + y) % 3 === 0 ? 5 : 6;
              }
              if ((x === 3 && y === 3) || (x === 4 && y === 3) || (x === 8 && y === 10) || (x === 3 && y === 10) || (x === 14 && y === 10)) return 6;
              if ((x === 8 && y === 3) || (x === 14 && y === 4)) return 8;
              return 0;
            }),
          },
        ],
        entities: [
          {
            id: "ent_elder",
            actor_id: "actor_elder",
            name: "Trưởng Lão Đạo Huyền",
            x: 6.5,
            y: 5.5,
            z: 0,
            model_scale: 1,
            model_rotation_y: 0,
            facing: 4,
            patrol_radius: 0,
            dialogue: ["Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang trỗi dậy."],
            dialogue_tree_id: "dlg_elder_intro",
            respawn_seconds: 0,
          },
          {
            id: "ent_practice_wolf",
            actor_id: "actor_wolf",
            name: "Sói Hoang Thám Thính",
            x: 14.5,
            y: 8.5,
            z: 0,
            model_scale: 1,
            model_rotation_y: -1.57,
            facing: 6,
            patrol_radius: 2.2,
            dialogue: [],
            dialogue_tree_id: null,
            respawn_seconds: 12,
          },
        ],
        portals: [
          { id: "portal_to_forest", name: "Sang Rừng U Minh", x: 16, y: 7, target_map_id: "map_forest", target_x: 2.0, target_y: 7.0 },
        ],
        spawn_x: 4.5,
        spawn_y: 7.5,
      },
      {
        id: "map_forest",
        name: "Rừng U Minh",
        width: 18,
        height: 14,
        ambient_color: "#171d1b",
        bgm_asset_id: null,
        layers: [
          {
            id: "layer_ground",
            name: "Mặt đất",
            kind: "ground",
            visible: true,
            cells: mkCells(18, 14, (x, y) => (y === 7 && x >= 1 && x <= 14 ? 2 : 7)),
          },
          {
            id: "layer_decor",
            name: "Cảnh vật & Vật cản",
            kind: "decor",
            visible: true,
            cells: mkCells(18, 14, (x, y) => {
              if ((x === 0 && y !== 7) || y === 0 || y === 13 || x === 17) return 6;
              if ((x === 6 && y === 4) || (x === 6 && y === 10)) return 6;
              if ((x === 11 && y === 3) || (x === 11 && y === 10)) return 5;
              if ((x === 7 && y === 4) || (x === 14 && y === 5) || (x === 14 && y === 9)) return 8;
              return 0;
            }),
          },
        ],
        entities: [
          { id: "ent_wolf_1", actor_id: "actor_wolf", name: "Sói Hoang U Minh", x: 8.5, y: 5.5, z: 0, model_scale: 1, model_rotation_y: -1.57, facing: 6, patrol_radius: 2.5, dialogue: [], dialogue_tree_id: null, respawn_seconds: 15 },
          { id: "ent_wolf_2", actor_id: "actor_wolf", name: "Sói Hoang U Minh", x: 9.5, y: 9.5, z: 0, model_scale: 1, model_rotation_y: -1.57, facing: 6, patrol_radius: 2.5, dialogue: [], dialogue_tree_id: null, respawn_seconds: 15 },
          { id: "ent_boss", actor_id: "actor_boss", name: "Yêu Lang Vương", x: 14.0, y: 7.0, z: 0, model_scale: 1.35, model_rotation_y: -1.57, facing: 6, patrol_radius: 3.0, dialogue: [], dialogue_tree_id: null, respawn_seconds: 30 },
        ],
        portals: [
          { id: "portal_to_village", name: "Về Thôn Thanh Vân", x: 1, y: 7, target_map_id: "map_village", target_x: 15.0, target_y: 7.0 },
        ],
        spawn_x: 2.5,
        spawn_y: 7.5,
      },
    ],
  };
}

let webProject: GameProject | null = null;
function getWebProject(): GameProject {
  if (!webProject) webProject = buildDemoProject();
  return webProject;
}

export const studioApi = {
  async getActiveProject(): Promise<ProjectEnvelope> {
    if (isTauriDesktop()) {
      return invoke<ProjectEnvelope>("get_active_project");
    }
    return {
      project_dir: "(Chế độ xem trước Web — Tauri Desktop lưu vào đĩa cục bộ)",
      project: structuredClone(getWebProject()),
      warnings: [],
    };
  },

  async saveActiveProject(project: GameProject): Promise<ProjectEnvelope> {
    if (isTauriDesktop()) {
      return invoke<ProjectEnvelope>("save_active_project", { project });
    }
    webProject = structuredClone(project);
    return {
      project_dir: "(Đã lưu trong phiên Web)",
      project: structuredClone(webProject),
      warnings: [],
    };
  },

  async createNewProject(name: string, viewMode: ViewMode): Promise<ProjectEnvelope> {
    if (isTauriDesktop()) {
      return invoke<ProjectEnvelope>("create_new_project", {
        name,
        viewMode,
        targetDir: null,
      });
    }
    webProject = { ...buildDemoProject(), name, view_mode: viewMode };
    return {
      project_dir: "(Dự án mới trên Web)",
      project: structuredClone(webProject),
      warnings: [],
    };
  },

  async listCatalogAssets(query: string, group: string): Promise<CatalogAssetItem[]> {
    if (isTauriDesktop()) {
      return invoke<CatalogAssetItem[]>("list_catalog_assets", { query, group });
    }
    const q = query.trim().toLowerCase();
    return webCatalog.filter((a) => {
      const okGroup = !group || group === "All" || a.group === group;
      const okQ = !q || a.name.toLowerCase().includes(q) || a.format.toLowerCase().includes(q);
      return okGroup && okQ;
    });
  },

  async pickAndScanFolder(): Promise<{ scanned: number; warnings: string[] } | null> {
    if (isTauriDesktop()) {
      const selected = await open({ directory: true, multiple: true, title: "Chọn thư mục tài nguyên hoặc thư mục game" });
      if (!selected) return null;
      const paths = Array.isArray(selected) ? selected : [selected];
      const report = await invoke<{ added_or_updated: number; warnings: string[] }>(
        "scan_asset_sources",
        { paths }
      );
      return { scanned: report.added_or_updated, warnings: report.warnings };
    }
    return {
      scanned: webCatalog.length,
      warnings: [
        "Đang chạy chế độ xem trước Web. Chạy bằng Tauri Desktop (`npx tauri dev`) để quét trực tiếp thư mục game UnityFS / Godot PCK / MPK / ZIP / RAR trên ổ cứng.",
      ],
    };
  },

  async discoverInstalledGames(): Promise<InstalledGameInfo[]> {
    if (isTauriDesktop()) {
      return invoke<InstalledGameInfo[]>("discover_installed_games");
    }
    return [];
  },

  async previewCatalogAsset(assetId: string): Promise<AssetPreviewResult> {
    if (isTauriDesktop()) {
      return invoke<AssetPreviewResult>("preview_catalog_asset", { assetId });
    }
    const item = webCatalog.find((a) => a.id === assetId);
    if (!item) {
      return { kind: "info", data_url: null, width: null, height: null, metadata: null, message: "Không tìm thấy tài nguyên." };
    }
    if (item.previewable_image) {
      const url =
        webAssetUrls.get(assetId) ||
        (item.group === "Map"
          ? buildProceduralTilesetDataUrl()
          : buildProceduralSpriteDataUrl("#2ea89c", "#e8f6f3", 8, 4));
      webAssetUrls.set(assetId, url);
      return {
        kind: "image",
        data_url: url,
        width: item.group === "Map" ? 256 : 192,
        height: item.group === "Map" ? 32 : 384,
        metadata: null,
        message: null,
      };
    }
    if (item.convertible_model) {
      return {
        kind: "model",
        data_url: null,
        width: null,
        height: null,
        metadata: { format: "glTF 2.0 (GLB)", bones: 28, clips: ["Idle", "Run", "Attack", "Howl"], vertices: 4280 },
        message: "Mô hình 3D sẵn sàng dựng sprite 4/8/16/32 hướng hoặc giữ nguyên GLB cho chế độ 3D.",
      };
    }
    return { kind: "info", data_url: null, width: null, height: null, metadata: null, message: item.detail };
  },

  async importCatalogAssetToProject(assetId: string): Promise<ProjectEnvelope> {
    if (isTauriDesktop()) {
      return invoke<ProjectEnvelope>("import_catalog_asset_to_project", {
        assetId,
        customName: null,
      });
    }
    const proj = getWebProject();
    const item = webCatalog.find((a) => a.id === assetId);
    if (item) {
      const relPath = `assets/images/${item.id}.png`;
      const existing = proj.assets.find((a) => a.source_asset_id === assetId);
      if (!existing) {
        const isMap = item.group === "Map";
        const url =
          webAssetUrls.get(assetId) ||
          (isMap
            ? buildProceduralTilesetDataUrl()
            : buildProceduralSpriteDataUrl(item.group === "Boss" ? "#c93b2b" : "#2ea89c", "#f2c76e", 8, 4));
        webAssetUrls.set(relPath, url);
        proj.assets.push({
          id: `asset_${item.id}`,
          name: item.name,
          kind: item.convertible_model
            ? "model3_d"
            : item.is_audio
              ? "audio"
              : isMap
                ? "tileset"
                : "sprite_sheet",
          relative_path: relPath,
          source_asset_id: assetId,
          sha256: "demo",
          width: isMap ? 256 : item.previewable_image ? 192 : null,
          height: isMap ? 32 : item.previewable_image ? 384 : null,
          directions: !isMap && item.previewable_image ? 8 : null,
          columns: isMap ? 8 : item.previewable_image ? 4 : null,
          rows: isMap ? 1 : item.previewable_image ? 8 : null,
        });
      }
    }
    return {
      project_dir: "(Dự án Web)",
      project: structuredClone(proj),
      warnings: [],
    };
  },

  async render3dDirectionalSprites(
    assetId: string,
    directions: number,
    frameSize: number,
    fps: number,
    pitchDegrees: number
  ): Promise<ProjectAssetRef> {
    if (isTauriDesktop()) {
      return invoke<ProjectAssetRef>("render_3d_directional_sprites", {
        request: {
          asset_id: assetId,
          directions,
          frame_size: frameSize,
          fps,
          pitch_degrees: pitchDegrees,
        },
      });
    }
    const proj = getWebProject();
    const id = `sprite3d_${Date.now()}`;
    const relPath = `assets/rendered_3d/${id}.png`;
    const url = buildProceduralSpriteDataUrl("#c93b2b", "#f2c14e", directions, 4);
    webAssetUrls.set(relPath, url);
    const ref: ProjectAssetRef = {
      id,
      name: `Sprite3D_${directions}huong.png`,
      kind: "sprite_sheet",
      relative_path: relPath,
      source_asset_id: assetId,
      sha256: "rendered-demo",
      width: 48 * 4,
      height: 48 * directions,
      directions,
      columns: 4,
      rows: directions,
    };
    proj.assets.push(ref);
    return ref;
  },

  async registerLocalWebFile(file: File, forceKind?: ProjectAssetRef["kind"]): Promise<ProjectAssetRef> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const proj = getWebProject();
    const id = `upload_${Date.now()}`;
    const relPath = `assets/uploads/${id}_${file.name}`;
    webAssetUrls.set(relPath, dataUrl);
    const lower = file.name.toLowerCase();
    const kind: ProjectAssetRef["kind"] =
      forceKind ||
      (lower.endsWith(".glb") || lower.endsWith(".gltf")
        ? "model3_d"
        : lower.endsWith(".wav") || lower.endsWith(".mp3") || lower.endsWith(".ogg")
          ? "audio"
          : "sprite_sheet");
    const ref: ProjectAssetRef = {
      id,
      name: file.name,
      kind,
      relative_path: relPath,
      source_asset_id: null,
      sha256: "upload",
      width: null,
      height: null,
      directions: kind === "sprite_sheet" ? 8 : null,
      columns: kind === "sprite_sheet" ? 4 : null,
      rows: kind === "sprite_sheet" ? 8 : null,
    };
    proj.assets.push(ref);
    return ref;
  },

  async readProjectAssetDataUrl(relativePath: string): Promise<string | null> {
    if (isTauriDesktop()) {
      try {
        return await invoke<string>("read_project_asset_data_url", { relativePath });
      } catch {
        return null;
      }
    }
    return webAssetUrls.get(relativePath) || null;
  },

  async exportGame(target: "web" | "bevy" | "godot", project: GameProject): Promise<ExportReport | null> {
    if (isTauriDesktop()) {
      const folder = await open({ directory: true, multiple: false, title: "Chọn thư mục xuất game" });
      if (!folder || Array.isArray(folder)) return null;
      await invoke("save_active_project", { project });
      return invoke<ExportReport>("export_game", { target, outputDir: folder });
    }
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.id}-${target}-project.json`;
    a.click();
    URL.revokeObjectURL(url);
    return {
      target: target === "web" ? "HTML5 / WebGL Standalone" : target === "bevy" ? "Bevy Native Standalone" : "Godot 4 Project",
      output_dir: "(Tải xuống qua trình duyệt)",
      entry_file: `${project.id}-${target}-project.json`,
      copied_assets: project.assets.length,
      notes: [
        "Trên bản Desktop Tauri (`npx tauri dev`), nút này xuất trọn thư mục index.html + runtime.js (Web), gói .exe Bevy, hoặc thư mục project.godot chạy được ngay.",
      ],
    };
  },

  async launchBevyNativePlaytest(project: GameProject): Promise<BevyLaunchReport> {
    if (isTauriDesktop()) {
      await invoke("save_active_project", { project });
      return invoke<BevyLaunchReport>("launch_bevy_native_playtest");
    }
    return {
      launched: false,
      binary_path: null,
      message:
        "Bevy Native Runtime mở cửa sổ đồ họa Rust độc lập khi chạy ứng dụng Desktop Tauri. Trong chế độ trình duyệt, bạn dùng bộ Chạy thử HTML5/WebGL nhúng ngay bên dưới.",
    };
  },
};
