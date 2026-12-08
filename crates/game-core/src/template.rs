use crate::{
    ActorDef, ActorRole, ActorStats, DialogueChoice, DialogueNode, DialogueTree,
    DirectionalSpriteConfig, EntityPlacement, GameMap, GameProject, ItemDef, ItemKind, LayerKind,
    Portal, ProjectSettings, QuestDef, QuestObjectiveKind, Scene3DSettings, SkillDef, SkillKind,
    TileDef, TileKind, TileLayer, ViewMode, PROJECT_SCHEMA_VERSION,
};

/// Creates a playable RPG/Action starter project with 2 connected maps,
/// tiles, skills, items, quests, branching NPC dialogue, monsters, and Boss.
pub fn create_starter_project(name: &str, view_mode: ViewMode) -> GameProject {
    let tile_palette = vec![
        TileDef {
            id: 1,
            name: "Cỏ Thanh Vân".into(),
            kind: TileKind::Ground,
            color: "#3f6a4b".into(),
            accent_color: "#4e7f5a".into(),
            solid: false,
            elevation: 0.0,
            asset_id: None,
            tile_col: 0,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 2,
            name: "Đường Đá".into(),
            kind: TileKind::Ground,
            color: "#8a7f6c".into(),
            accent_color: "#a49883".into(),
            solid: false,
            elevation: 0.05,
            asset_id: None,
            tile_col: 1,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 3,
            name: "Suối Ngọc".into(),
            kind: TileKind::Water,
            color: "#2b6f8e".into(),
            accent_color: "#4795b5".into(),
            solid: true,
            elevation: -0.2,
            asset_id: None,
            tile_col: 2,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 4,
            name: "Cầu Gỗ".into(),
            kind: TileKind::Bridge,
            color: "#91633d".into(),
            accent_color: "#b07c50".into(),
            solid: false,
            elevation: 0.1,
            asset_id: None,
            tile_col: 3,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 5,
            name: "Tường Đá Cổ".into(),
            kind: TileKind::Wall,
            color: "#525866".into(),
            accent_color: "#6b7280".into(),
            solid: true,
            elevation: 1.0,
            asset_id: None,
            tile_col: 4,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 6,
            name: "Tùng Bách".into(),
            kind: TileKind::Prop,
            color: "#234a36".into(),
            accent_color: "#33694d".into(),
            solid: true,
            elevation: 1.2,
            asset_id: None,
            tile_col: 5,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 7,
            name: "Đất Rừng U Minh".into(),
            kind: TileKind::Ground,
            color: "#3e463b".into(),
            accent_color: "#4f594a".into(),
            solid: false,
            elevation: 0.0,
            asset_id: None,
            tile_col: 6,
            tile_row: 0,
            tile_src_size: 32,
        },
        TileDef {
            id: 8,
            name: "Đá Linh Khí".into(),
            kind: TileKind::Prop,
            color: "#2f7a72".into(),
            accent_color: "#5bd6c5".into(),
            solid: true,
            elevation: 0.9,
            asset_id: None,
            tile_col: 7,
            tile_row: 0,
            tile_src_size: 32,
        },
    ];

    let skills = vec![
        SkillDef {
            id: "skill_sword_slash".into(),
            name: "Thanh Vân Trảm".into(),
            kind: SkillKind::Melee,
            mp_cost: 0,
            damage_multiplier: 1.0,
            range: 1.7,
            cooldown: 0.45,
            color: "#e6c36a".into(),
            effect_asset_id: None,
            sound_asset_id: None,
            description: "Đòn kiếm cơ bản chém theo hướng đang nhìn.".into(),
        },
        SkillDef {
            id: "skill_spirit_blade".into(),
            name: "Ngự Kiếm Phi Hành".into(),
            kind: SkillKind::Projectile,
            mp_cost: 12,
            damage_multiplier: 1.8,
            range: 3.4,
            cooldown: 1.6,
            color: "#5bd6c5".into(),
            effect_asset_id: None,
            sound_asset_id: None,
            description: "Phóng kiếm khí tầm xa gây sát thương xuyên thẳng.".into(),
        },
        SkillDef {
            id: "skill_jade_barrier".into(),
            name: "Hồi Nguyên Quyết".into(),
            kind: SkillKind::Heal,
            mp_cost: 18,
            damage_multiplier: 0.35,
            range: 0.0,
            cooldown: 4.2,
            color: "#69db7c".into(),
            effect_asset_id: None,
            sound_asset_id: None,
            description: "Điều tức hồi 35% sinh lực tức thì.".into(),
        },
        SkillDef {
            id: "skill_thunder_nova".into(),
            name: "Thần Kiếm Ngự Lôi".into(),
            kind: SkillKind::Area,
            mp_cost: 24,
            damage_multiplier: 2.3,
            range: 2.8,
            cooldown: 3.8,
            color: "#f2c14e".into(),
            effect_asset_id: None,
            sound_asset_id: None,
            description: "Triệu hồi lôi kiếm đánh diện rộng quanh thân.".into(),
        },
    ];

    let items = vec![
        ItemDef {
            id: "item_hp_pill".into(),
            name: "Hồi Huyết Đan".into(),
            kind: ItemKind::Consumable,
            hp_restore: 65,
            mp_restore: 0,
            attack_bonus: 0,
            defense_bonus: 0,
            price: 30,
            color: "#d9584f".into(),
            icon_asset_id: None,
            description: "Linh đan hồi ngay 65 HP khi chiến đấu.".into(),
        },
        ItemDef {
            id: "item_mp_pill".into(),
            name: "Tụ Linh Đan".into(),
            kind: ItemKind::Consumable,
            hp_restore: 0,
            mp_restore: 45,
            attack_bonus: 0,
            defense_bonus: 0,
            price: 35,
            color: "#3b9ab2".into(),
            icon_asset_id: None,
            description: "Bổ sung 45 MP để thi triển Ngự Kiếm và Lôi Quyết.".into(),
        },
        ItemDef {
            id: "item_thanh_van_sword".into(),
            name: "Thanh Vân Kiếm".into(),
            kind: ItemKind::Weapon,
            hp_restore: 0,
            mp_restore: 0,
            attack_bonus: 12,
            defense_bonus: 2,
            price: 250,
            color: "#5bd6c5".into(),
            icon_asset_id: None,
            description: "Bảo kiếm Thanh Vân môn, tăng +12 Tấn công và +2 Phòng thủ.".into(),
        },
    ];

    let quests = vec![
        QuestDef {
            id: "quest_clear_wolves".into(),
            title: "Trừ Yêu Rừng U Minh".into(),
            description: "Tiêu diệt 2 Sói Hoang U Minh quấy phá ngoài rìa thôn.".into(),
            giver_actor_id: Some("actor_elder".into()),
            objective_kind: QuestObjectiveKind::KillActor,
            target_id: "actor_wolf".into(),
            target_count: 2,
            reward_exp: 120,
            reward_item_id: Some("item_thanh_van_sword".into()),
        },
        QuestDef {
            id: "quest_slay_boss".into(),
            title: "Hạ Gục Yêu Lang Vương".into(),
            description: "Tiến sâu vào Rừng U Minh và đánh bại Yêu Lang Vương.".into(),
            giver_actor_id: Some("actor_elder".into()),
            objective_kind: QuestObjectiveKind::KillActor,
            target_id: "actor_boss".into(),
            target_count: 1,
            reward_exp: 260,
            reward_item_id: Some("item_hp_pill".into()),
        },
    ];

    let dialogues = vec![DialogueTree {
        id: "dlg_elder_intro".into(),
        name: "Hội thoại Trưởng Lão Đạo Huyền".into(),
        start_node_id: "node_greet".into(),
        nodes: vec![
            DialogueNode {
                id: "node_greet".into(),
                speaker: "Trưởng Lão Đạo Huyền".into(),
                text: "Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang dâng cao, sói yêu đã kéo tới gần cầu gỗ.".into(),
                choices: vec![
                    DialogueChoice {
                        label: "Nhận nhiệm vụ: Trừ Yêu Rừng U Minh".into(),
                        next_node_id: Some("node_accept".into()),
                        grant_quest_id: Some("quest_clear_wolves".into()),
                        give_item_id: Some("item_hp_pill".into()),
                    },
                    DialogueChoice {
                        label: "Hỏi cách thi triển kiếm pháp".into(),
                        next_node_id: Some("node_tips".into()),
                        grant_quest_id: None,
                        give_item_id: None,
                    },
                    DialogueChoice {
                        label: "Xin phép cáo từ".into(),
                        next_node_id: None,
                        grant_quest_id: None,
                        give_item_id: None,
                    },
                ],
            },
            DialogueNode {
                id: "node_accept".into(),
                speaker: "Trưởng Lão Đạo Huyền".into(),
                text: "Tốt lắm! Ta tặng con 1 viên Hồi Huyết Đan. Hãy qua cầu gỗ bước vào cổng xanh để sang Rừng U Minh.".into(),
                choices: vec![DialogueChoice {
                    label: "Đệ tử xin lĩnh mệnh!".into(),
                    next_node_id: None,
                    grant_quest_id: None,
                    give_item_id: None,
                }],
            },
            DialogueNode {
                id: "node_tips".into(),
                speaker: "Trưởng Lão Đạo Huyền".into(),
                text: "WASD di chuyển, Space/J chém thường, K phóng Ngự Kiếm, L Hồi Nguyên Quyết, U tung Ngự Lôi diện rộng, phím 1–3 dùng nhanh đan dược.".into(),
                choices: vec![
                    DialogueChoice {
                        label: "Quay lại nhận nhiệm vụ".into(),
                        next_node_id: Some("node_greet".into()),
                        grant_quest_id: None,
                        give_item_id: None,
                    },
                    DialogueChoice {
                        label: "Đa tạ Trưởng Lão".into(),
                        next_node_id: None,
                        grant_quest_id: None,
                        give_item_id: None,
                    },
                ],
            },
        ],
    }];

    let actors = vec![
        ActorDef {
            id: "actor_hero".into(),
            name: "Đệ Tử Thanh Vân".into(),
            role: ActorRole::Player,
            color: "#2ea89c".into(),
            accent_color: "#e8f6f3".into(),
            stats: ActorStats {
                max_hp: 160,
                max_mp: 90,
                attack: 24,
                defense: 8,
                move_speed: 4.4,
                attack_range: 1.7,
                attack_cooldown: 0.45,
                exp_reward: 0,
            },
            sprite: DirectionalSpriteConfig {
                directions: 8,
                ..DirectionalSpriteConfig::default()
            },
            model_3d_asset_id: None,
            skill_ids: vec![
                "skill_sword_slash".into(),
                "skill_spirit_blade".into(),
                "skill_jade_barrier".into(),
                "skill_thunder_nova".into(),
            ],
            default_dialogue: vec![],
        },
        ActorDef {
            id: "actor_elder".into(),
            name: "Trưởng Lão Đạo Huyền".into(),
            role: ActorRole::Npc,
            color: "#c79a4b".into(),
            accent_color: "#f8ebd2".into(),
            stats: ActorStats {
                max_hp: 300,
                max_mp: 200,
                attack: 0,
                defense: 20,
                move_speed: 0.0,
                attack_range: 0.0,
                attack_cooldown: 1.0,
                exp_reward: 0,
            },
            sprite: DirectionalSpriteConfig {
                directions: 4,
                ..DirectionalSpriteConfig::default()
            },
            model_3d_asset_id: None,
            skill_ids: vec![],
            default_dialogue: vec![
                "Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang trỗi dậy.".into(),
                "Hãy qua cầu gỗ, bước vào cổng dịch chuyển và tiêu diệt Yêu Lang Vương.".into(),
            ],
        },
        ActorDef {
            id: "actor_wolf".into(),
            name: "Sói Hoang U Minh".into(),
            role: ActorRole::Monster,
            color: "#a84a42".into(),
            accent_color: "#e2a29b".into(),
            stats: ActorStats {
                max_hp: 75,
                max_mp: 0,
                attack: 14,
                defense: 4,
                move_speed: 2.5,
                attack_range: 1.3,
                attack_cooldown: 1.1,
                exp_reward: 35,
            },
            sprite: DirectionalSpriteConfig {
                directions: 8,
                ..DirectionalSpriteConfig::default()
            },
            model_3d_asset_id: None,
            skill_ids: vec![],
            default_dialogue: vec![],
        },
        ActorDef {
            id: "actor_boss".into(),
            name: "Yêu Lang Vương".into(),
            role: ActorRole::Boss,
            color: "#c93b2b".into(),
            accent_color: "#f2c14e".into(),
            stats: ActorStats {
                max_hp: 260,
                max_mp: 60,
                attack: 26,
                defense: 9,
                move_speed: 2.9,
                attack_range: 1.8,
                attack_cooldown: 0.95,
                exp_reward: 180,
            },
            sprite: DirectionalSpriteConfig {
                directions: 8,
                scale: 1.35,
                ..DirectionalSpriteConfig::default()
            },
            model_3d_asset_id: None,
            skill_ids: vec![],
            default_dialogue: vec![],
        },
    ];

    let village = build_village_map();
    let forest = build_forest_map();

    GameProject {
        schema_version: PROJECT_SCHEMA_VERSION,
        id: "proj_thanh_van_demo".into(),
        name: if name.trim().is_empty() {
            "Tru Tiên Khởi Nguyên".into()
        } else {
            name.trim().into()
        },
        author: "Game Studio".into(),
        view_mode,
        start_map_id: village.id.clone(),
        player_actor_id: "actor_hero".into(),
        tile_size: 48,
        iso_tile_width: 68,
        iso_tile_height: 34,
        settings: ProjectSettings::default(),
        scene_3d: Scene3DSettings::default(),
        assets: vec![],
        tile_palette,
        actors,
        skills,
        items,
        quests,
        dialogues,
        maps: vec![village, forest],
    }
}

fn build_village_map() -> GameMap {
    let width = 18;
    let height = 14;
    let mut ground = TileLayer::empty("layer_ground", "Mặt đất", LayerKind::Ground, width, height);
    let mut decor =
        TileLayer::empty("layer_decor", "Cảnh vật & Vật cản", LayerKind::Decor, width, height);

    for y in 0..height {
        for x in 0..width {
            ground.set(width, x, y, 1);
            if x == 11 || x == 12 {
                ground.set(width, x, y, 3);
            }
            if y == 7 && (2..=16).contains(&x) {
                ground.set(width, x, y, if x == 11 || x == 12 { 4 } else { 2 });
            }
            if x == 5 && (3..=10).contains(&y) {
                ground.set(width, x, y, 2);
            }
            if x == 0 || y == 0 || y == height - 1 || (x == width - 1 && y != 7) {
                decor.set(width, x, y, if (x + y) % 3 == 0 { 5 } else { 6 });
            }
        }
    }
    for (x, y, tile) in [
        (3, 3, 6),
        (4, 3, 6),
        (8, 3, 8),
        (8, 10, 6),
        (3, 10, 6),
        (14, 4, 8),
        (14, 10, 6),
    ] {
        decor.set(width, x, y, tile);
    }

    GameMap {
        id: "map_village".into(),
        name: "Thôn Thanh Vân".into(),
        width,
        height,
        ambient_color: "#1a2824".into(),
        bgm_asset_id: None,
        layers: vec![ground, decor],
        entities: vec![
            EntityPlacement {
                id: "ent_elder".into(),
                actor_id: "actor_elder".into(),
                name: "Trưởng Lão Đạo Huyền".into(),
                x: 6.5,
                y: 5.5,
                z: 0.0,
                model_scale: 1.0,
                model_rotation_y: 0.0,
                facing: 4,
                patrol_radius: 0.0,
                dialogue: vec![
                    "Chào đệ tử! Yêu khí ngoài Rừng U Minh phía Đông đang trỗi dậy.".into(),
                ],
                dialogue_tree_id: Some("dlg_elder_intro".into()),
                respawn_seconds: 0.0,
            },
            EntityPlacement {
                id: "ent_practice_wolf".into(),
                actor_id: "actor_wolf".into(),
                name: "Sói Hoang Thám Thính".into(),
                x: 14.5,
                y: 8.5,
                z: 0.0,
                model_scale: 1.0,
                model_rotation_y: -1.57,
                facing: 6,
                patrol_radius: 2.2,
                dialogue: vec![],
                dialogue_tree_id: None,
                respawn_seconds: 12.0,
            },
        ],
        portals: vec![Portal {
            id: "portal_to_forest".into(),
            name: "Sang Rừng U Minh".into(),
            x: 16,
            y: 7,
            target_map_id: "map_forest".into(),
            target_x: 2.0,
            target_y: 7.0,
        }],
        spawn_x: 4.5,
        spawn_y: 7.5,
    }
}

fn build_forest_map() -> GameMap {
    let width = 18;
    let height = 14;
    let mut ground = TileLayer::empty("layer_ground", "Mặt đất", LayerKind::Ground, width, height);
    let mut decor =
        TileLayer::empty("layer_decor", "Cảnh vật & Vật cản", LayerKind::Decor, width, height);

    for y in 0..height {
        for x in 0..width {
            ground.set(width, x, y, 7);
            if y == 7 && (1..=14).contains(&x) {
                ground.set(width, x, y, 2);
            }
            if (x == 0 && y != 7) || y == 0 || y == height - 1 || x == width - 1 {
                decor.set(width, x, y, 6);
            }
        }
    }
    for (x, y, tile) in [
        (6, 4, 6),
        (7, 4, 8),
        (6, 10, 6),
        (11, 3, 5),
        (11, 10, 5),
        (14, 5, 8),
        (14, 9, 8),
    ] {
        decor.set(width, x, y, tile);
    }

    GameMap {
        id: "map_forest".into(),
        name: "Rừng U Minh".into(),
        width,
        height,
        ambient_color: "#191f1d".into(),
        bgm_asset_id: None,
        layers: vec![ground, decor],
        entities: vec![
            EntityPlacement {
                id: "ent_wolf_1".into(),
                actor_id: "actor_wolf".into(),
                name: "Sói Hoang U Minh".into(),
                x: 8.5,
                y: 5.5,
                z: 0.0,
                model_scale: 1.0,
                model_rotation_y: -1.57,
                facing: 6,
                patrol_radius: 2.5,
                dialogue: vec![],
                dialogue_tree_id: None,
                respawn_seconds: 15.0,
            },
            EntityPlacement {
                id: "ent_wolf_2".into(),
                actor_id: "actor_wolf".into(),
                name: "Sói Hoang U Minh".into(),
                x: 9.5,
                y: 9.5,
                z: 0.0,
                model_scale: 1.0,
                model_rotation_y: -1.57,
                facing: 6,
                patrol_radius: 2.5,
                dialogue: vec![],
                dialogue_tree_id: None,
                respawn_seconds: 15.0,
            },
            EntityPlacement {
                id: "ent_boss".into(),
                actor_id: "actor_boss".into(),
                name: "Yêu Lang Vương".into(),
                x: 14.0,
                y: 7.0,
                z: 0.0,
                model_scale: 1.35,
                model_rotation_y: -1.57,
                facing: 6,
                patrol_radius: 3.0,
                dialogue: vec![],
                dialogue_tree_id: None,
                respawn_seconds: 30.0,
            },
        ],
        portals: vec![Portal {
            id: "portal_to_village".into(),
            name: "Về Thôn Thanh Vân".into(),
            x: 1,
            y: 7,
            target_map_id: "map_village".into(),
            target_x: 15.0,
            target_y: 7.0,
        }],
        spawn_x: 2.5,
        spawn_y: 7.5,
    }
}
