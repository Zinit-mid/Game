use anyhow::{Context, Result};
use game_core::{load_project, validate_project, GameProject, ViewMode};
use std::env;
use std::path::PathBuf;

fn resolve_project_path() -> PathBuf {
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--project" {
            if let Some(path) = args.next() {
                return PathBuf::from(path);
            }
        } else if !arg.starts_with('-') {
            return PathBuf::from(arg);
        }
    }
    env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("project.json")))
        .unwrap_or_else(|| PathBuf::from("project.json"))
}

fn main() -> Result<()> {
    let path = resolve_project_path();
    let (project_dir, project) = load_project(&path)
        .with_context(|| format!("Không nạp được dự án tại {}", path.display()))?;

    let warnings = validate_project(&project);
    println!(
        "[Bevy Runtime] Dự án: {} | Chế độ: {} | Bản đồ: {} | Nhân vật: {} | Kỹ năng: {} | Vật phẩm: {} | Nhiệm vụ: {}",
        project.name,
        project.view_mode.label(),
        project.maps.len(),
        project.actors.len(),
        project.skills.len(),
        project.items.len(),
        project.quests.len()
    );
    for w in &warnings {
        eprintln!("[Cảnh báo] {w}");
    }

    run_runtime(project_dir, project)
}

#[cfg(feature = "native-window")]
fn run_runtime(project_dir: PathBuf, project: GameProject) -> Result<()> {
    if project.view_mode == ViewMode::Scene3D {
        run_bevy_3d(project_dir, project)
    } else {
        run_bevy_2d(project_dir, project)
    }
}

#[cfg(feature = "native-window")]
fn parse_hex_color(hex: &str) -> bevy::prelude::Color {
    let s = hex.trim_start_matches('#');
    if s.len() >= 6 {
        let r = u8::from_str_radix(&s[0..2], 16).unwrap_or(120) as f32 / 255.0;
        let g = u8::from_str_radix(&s[2..4], 16).unwrap_or(140) as f32 / 255.0;
        let b = u8::from_str_radix(&s[4..6], 16).unwrap_or(130) as f32 / 255.0;
        bevy::prelude::Color::srgb(r, g, b)
    } else {
        bevy::prelude::Color::srgb(0.4, 0.5, 0.45)
    }
}

#[cfg(feature = "native-window")]
fn is_solid_cell(project: &GameProject, map: &game_core::GameMap, x: f32, y: f32) -> bool {
    let tx = x.floor() as i32;
    let ty = y.floor() as i32;
    if tx < 0 || ty < 0 || tx >= map.width as i32 || ty >= map.height as i32 {
        return true;
    }
    for layer in &map.layers {
        if !layer.visible {
            continue;
        }
        let tid = layer.get(map.width, tx as u32, ty as u32);
        if tid == 0 {
            continue;
        }
        if let Some(def) = project.tile_palette.iter().find(|t| t.id == tid) {
            if def.solid {
                return true;
            }
        }
    }
    false
}

/// Real Bevy 3D PBR runtime supporting terrain elevation tiles, GLB models from asset-core,
/// directional lighting, third-person follow camera, and tile collision.
#[cfg(feature = "native-window")]
fn run_bevy_3d(project_dir: PathBuf, project: GameProject) -> Result<()> {
    use bevy::prelude::*;

    #[derive(Resource)]
    struct Runtime3DState {
        project_dir: PathBuf,
        project: GameProject,
        active_map_id: String,
    }

    #[derive(Component)]
    struct Player3D {
        wx: f32,
        wy: f32,
        speed: f32,
    }

    fn setup_3d(
        mut commands: Commands,
        state: Res<Runtime3DState>,
        mut meshes: ResMut<Assets<Mesh>>,
        mut materials: ResMut<Assets<StandardMaterial>>,
        asset_server: Res<AssetServer>,
    ) {
        let project = &state.project;
        let Some(map) = project
            .maps
            .iter()
            .find(|m| m.id == state.active_map_id)
            .or_else(|| project.maps.first())
        else {
            return;
        };

        commands.insert_resource(AmbientLight {
            color: Color::srgb(0.82, 0.9, 0.88),
            brightness: 380.0,
        });
        commands.spawn((
            DirectionalLight {
                color: parse_hex_color(&project.scene_3d.sun_color),
                illuminance: 14_000.0,
                shadows_enabled: true,
                ..default()
            },
            Transform::from_xyz(12.0, 22.0, 14.0).looking_at(Vec3::ZERO, Vec3::Y),
        ));

        let half_w = map.width as f32 * 0.5;
        let half_h = map.height as f32 * 0.5;
        let base_h = project.scene_3d.ground_tile_height.max(0.2);

        for (layer_idx, layer) in map.layers.iter().enumerate() {
            if !layer.visible {
                continue;
            }
            for y in 0..map.height {
                for x in 0..map.width {
                    let tid = layer.get(map.width, x, y);
                    if tid == 0 {
                        continue;
                    }
                    let Some(def) = project.tile_palette.iter().find(|t| t.id == tid) else {
                        continue;
                    };
                    let h = if layer_idx == 0 {
                        (base_h + def.elevation * 0.45).max(0.15)
                    } else {
                        (0.75 + def.elevation * 0.85).max(0.5)
                    };
                    let width_xz = if layer_idx == 0 { 0.98 } else { 0.72 };
                    let y_center = if layer_idx == 0 {
                        h * 0.5 - base_h
                    } else {
                        h * 0.5
                    };
                    commands.spawn((
                        Mesh3d(meshes.add(Cuboid::new(width_xz, h, width_xz))),
                        MeshMaterial3d(materials.add(StandardMaterial {
                            base_color: parse_hex_color(&def.color),
                            perceptual_roughness: 0.78,
                            ..default()
                        })),
                        Transform::from_xyz(
                            x as f32 + 0.5 - half_w,
                            y_center,
                            y as f32 + 0.5 - half_h,
                        ),
                    ));
                }
            }
        }

        // Spawn Entities (load real GLB from asset-core when bound, otherwise stylized PBR capsule)
        for ent in &map.entities {
            let actor = project.actors.iter().find(|a| a.id == ent.actor_id);
            let wx = ent.x - half_w;
            let wz = ent.y - half_h;
            let scale = ent.model_scale.max(0.2);
            let glb_path = actor
                .and_then(|a| a.model_3d_asset_id.as_ref())
                .and_then(|aid| project.assets.iter().find(|r| &r.id == aid))
                .map(|r| state.project_dir.join(&r.relative_path))
                .filter(|p| p.is_file());

            if let Some(path) = glb_path {
                commands.spawn((
                    SceneRoot(asset_server.load(GltfAssetLabel::Scene(0).from_asset(path))),
                    Transform::from_xyz(wx, ent.z, wz)
                        .with_rotation(Quat::from_rotation_y(ent.model_rotation_y))
                        .with_scale(Vec3::splat(scale)),
                ));
            } else {
                let color = actor
                    .map(|a| parse_hex_color(&a.color))
                    .unwrap_or(Color::srgb(0.85, 0.65, 0.25));
                commands.spawn((
                    Mesh3d(meshes.add(Capsule3d::new(0.32 * scale, 0.72 * scale))),
                    MeshMaterial3d(materials.add(StandardMaterial {
                        base_color: color,
                        perceptual_roughness: 0.45,
                        ..default()
                    })),
                    Transform::from_xyz(wx, ent.z + 0.68 * scale, wz),
                ));
            }
        }

        // Player 3D
        let player_actor = project
            .actors
            .iter()
            .find(|a| a.id == project.player_actor_id);
        let speed = player_actor.map(|a| a.stats.move_speed).unwrap_or(4.4);
        let px = map.spawn_x - half_w;
        let pz = map.spawn_y - half_h;
        let player_glb = player_actor
            .and_then(|a| a.model_3d_asset_id.as_ref())
            .and_then(|aid| project.assets.iter().find(|r| &r.id == aid))
            .map(|r| state.project_dir.join(&r.relative_path))
            .filter(|p| p.is_file());

        if let Some(path) = player_glb {
            commands.spawn((
                SceneRoot(asset_server.load(GltfAssetLabel::Scene(0).from_asset(path))),
                Transform::from_xyz(px, 0.0, pz),
                Player3D {
                    wx: map.spawn_x,
                    wy: map.spawn_y,
                    speed,
                },
            ));
        } else {
            let color = player_actor
                .map(|a| parse_hex_color(&a.color))
                .unwrap_or(Color::srgb(0.22, 0.75, 0.66));
            commands.spawn((
                Mesh3d(meshes.add(Capsule3d::new(0.32, 0.76))),
                MeshMaterial3d(materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: 0.4,
                    ..default()
                })),
                Transform::from_xyz(px, 0.7, pz),
                Player3D {
                    wx: map.spawn_x,
                    wy: map.spawn_y,
                    speed,
                },
            ));
        }

        let pitch = project.scene_3d.camera_pitch_deg.to_radians();
        let dist = project.scene_3d.camera_distance.max(5.0);
        let cam_pos = Vec3::new(px, dist * pitch.sin(), pz + dist * pitch.cos());
        commands.spawn((
            Camera3d::default(),
            Transform::from_translation(cam_pos).looking_at(Vec3::new(px, 0.6, pz), Vec3::Y),
        ));
    }

    fn move_player_3d(
        keys: Res<ButtonInput<KeyCode>>,
        time: Res<Time>,
        state: Res<Runtime3DState>,
        mut player_q: Query<(&mut Player3D, &mut Transform)>,
        mut cam_q: Query<&mut Transform, (With<Camera3d>, Without<Player3D>)>,
    ) {
        let Ok((mut player, mut transform)) = player_q.get_single_mut() else {
            return;
        };
        let Some(map) = state
            .project
            .maps
            .iter()
            .find(|m| m.id == state.active_map_id)
            .or_else(|| state.project.maps.first())
        else {
            return;
        };
        let mut dir = Vec2::ZERO;
        if keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp) {
            dir.y -= 1.0;
        }
        if keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown) {
            dir.y += 1.0;
        }
        if keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft) {
            dir.x -= 1.0;
        }
        if keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight) {
            dir.x += 1.0;
        }
        let half_w = map.width as f32 * 0.5;
        let half_h = map.height as f32 * 0.5;
        if dir != Vec2::ZERO {
            let n = dir.normalize();
            let step = player.speed * time.delta_secs();
            let nx = player.wx + n.x * step;
            let ny = player.wy + n.y * step;
            if !is_solid_cell(&state.project, map, nx, player.wy) {
                player.wx = nx;
            }
            if !is_solid_cell(&state.project, map, player.wx, ny) {
                player.wy = ny;
            }
            transform.translation.x = player.wx - half_w;
            transform.translation.z = player.wy - half_h;
            transform.rotation = Quat::from_rotation_y(n.x.atan2(n.y));
        }
        if let Ok(mut cam) = cam_q.get_single_mut() {
            let pitch = state.project.scene_3d.camera_pitch_deg.to_radians();
            let dist = state.project.scene_3d.camera_distance.max(5.0);
            let target = Vec3::new(transform.translation.x, 0.6, transform.translation.z);
            cam.translation = Vec3::new(
                target.x,
                dist * pitch.sin(),
                target.z + dist * pitch.cos(),
            );
            cam.look_at(target, Vec3::Y);
        }
    }

    let title = format!("{} (Bevy 3D Native)", project.name);
    let width = project.settings.window_width as f32;
    let height = project.settings.window_height as f32;
    let active_map_id = project.start_map_id.clone();

    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title,
                resolution: (width, height).into(),
                ..default()
            }),
            ..default()
        }))
        .insert_resource(Runtime3DState {
            project_dir,
            project,
            active_map_id,
        })
        .add_systems(Startup, setup_3d)
        .add_systems(Update, move_player_3d)
        .run();
    Ok(())
}

#[cfg(feature = "native-window")]
fn run_bevy_2d(project_dir: PathBuf, project: GameProject) -> Result<()> {
    use bevy::prelude::*;

    #[derive(Resource)]
    struct RuntimeState {
        project_dir: PathBuf,
        project: GameProject,
        active_map_id: String,
    }

    #[derive(Component)]
    struct PlayerMarker {
        wx: f32,
        wy: f32,
        speed: f32,
    }

    fn world_to_screen(project: &GameProject, wx: f32, wy: f32, map_w: u32, map_h: u32) -> Vec2 {
        let cx = wx - map_w as f32 * 0.5;
        let cy = wy - map_h as f32 * 0.5;
        if project.view_mode == ViewMode::Isometric25D {
            let tw = project.iso_tile_width as f32;
            let th = project.iso_tile_height as f32;
            Vec2::new((cx - cy) * tw * 0.5, -(cx + cy) * th * 0.5)
        } else {
            let ts = project.tile_size as f32;
            Vec2::new(cx * ts, -cy * ts)
        }
    }

    fn setup(mut commands: Commands, state: Res<RuntimeState>, asset_server: Res<AssetServer>) {
        commands.spawn(Camera2d);
        let project = &state.project;
        let Some(map) = project
            .maps
            .iter()
            .find(|m| m.id == state.active_map_id)
            .or_else(|| project.maps.first())
        else {
            return;
        };

        let ts = project.tile_size as f32;
        let is_iso = project.view_mode == ViewMode::Isometric25D;

        for (layer_idx, layer) in map.layers.iter().enumerate() {
            if !layer.visible {
                continue;
            }
            for y in 0..map.height {
                for x in 0..map.width {
                    let tid = layer.get(map.width, x, y);
                    if tid == 0 {
                        continue;
                    }
                    let Some(def) = project.tile_palette.iter().find(|t| t.id == tid) else {
                        continue;
                    };
                    let color = parse_hex_color(&def.color);
                    let pos = world_to_screen(project, x as f32 + 0.5, y as f32 + 0.5, map.width, map.height);
                    let z = if layer_idx == 0 {
                        0.0
                    } else {
                        5.0 + (x + y) as f32 * 0.01
                    };
                    let size = if is_iso {
                        Vec2::new(project.iso_tile_width as f32 * 0.68, project.iso_tile_height as f32 * 0.9)
                    } else {
                        Vec2::splat(ts - 1.0)
                    };
                    commands.spawn((
                        Sprite::from_color(color, size),
                        Transform::from_xyz(pos.x, pos.y + def.elevation * 8.0, z),
                    ));
                }
            }
        }

        for ent in &map.entities {
            let actor = project.actors.iter().find(|a| a.id == ent.actor_id);
            let color = actor
                .map(|a| parse_hex_color(&a.color))
                .unwrap_or(Color::srgb(0.85, 0.65, 0.25));
            let pos = world_to_screen(project, ent.x, ent.y, map.width, map.height);
            commands.spawn((
                Sprite::from_color(color, Vec2::splat(ts * 0.65)),
                Transform::from_xyz(pos.x, pos.y, 10.0 + (ent.x + ent.y) * 0.01),
            ));
        }

        let player_actor = project
            .actors
            .iter()
            .find(|a| a.id == project.player_actor_id);
        let color = player_actor
            .map(|a| parse_hex_color(&a.color))
            .unwrap_or(Color::srgb(0.22, 0.75, 0.66));
        let speed = player_actor.map(|a| a.stats.move_speed).unwrap_or(4.2);
        let ppos = world_to_screen(project, map.spawn_x, map.spawn_y, map.width, map.height);

        let sprite = player_actor
            .and_then(|a| a.sprite.asset_id.as_ref())
            .and_then(|aid| project.assets.iter().find(|r| &r.id == aid))
            .map(|r| state.project_dir.join(&r.relative_path))
            .filter(|p| p.is_file())
            .map(|path| Sprite::from_image(asset_server.load(path)))
            .unwrap_or_else(|| Sprite::from_color(color, Vec2::splat(ts * 0.72)));

        commands.spawn((
            sprite,
            Transform::from_xyz(ppos.x, ppos.y, 12.0),
            PlayerMarker {
                wx: map.spawn_x,
                wy: map.spawn_y,
                speed,
            },
        ));
    }

    fn move_player(
        keys: Res<ButtonInput<KeyCode>>,
        time: Res<Time>,
        state: Res<RuntimeState>,
        mut player_q: Query<(&mut PlayerMarker, &mut Transform)>,
        mut cam_q: Query<&mut Transform, (With<Camera2d>, Without<PlayerMarker>)>,
    ) {
        let Ok((mut player, mut transform)) = player_q.get_single_mut() else {
            return;
        };
        let Some(map) = state
            .project
            .maps
            .iter()
            .find(|m| m.id == state.active_map_id)
            .or_else(|| state.project.maps.first())
        else {
            return;
        };
        let mut ix = 0.0f32;
        let mut iy = 0.0f32;
        if keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp) {
            iy -= 1.0;
        }
        if keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown) {
            iy += 1.0;
        }
        if keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft) {
            ix -= 1.0;
        }
        if keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight) {
            ix += 1.0;
        }
        if ix != 0.0 || iy != 0.0 {
            let (mut mx, mut my) = if state.project.view_mode == ViewMode::Isometric25D {
                (ix + iy, iy - ix)
            } else {
                (ix, iy)
            };
            let len = (mx * mx + my * my).sqrt().max(0.001);
            mx /= len;
            my /= len;
            let step = player.speed * time.delta_secs();
            let nx = player.wx + mx * step;
            let ny = player.wy + my * step;
            if !is_solid_cell(&state.project, map, nx, player.wy) {
                player.wx = nx;
            }
            if !is_solid_cell(&state.project, map, player.wx, ny) {
                player.wy = ny;
            }
            let pos = world_to_screen(&state.project, player.wx, player.wy, map.width, map.height);
            transform.translation.x = pos.x;
            transform.translation.y = pos.y;
            transform.translation.z = 10.0 + (player.wx + player.wy) * 0.01;
        }
        if let Ok(mut cam) = cam_q.get_single_mut() {
            cam.translation.x = transform.translation.x;
            cam.translation.y = transform.translation.y;
        }
    }

    let title = project.name.clone();
    let width = project.settings.window_width as f32;
    let height = project.settings.window_height as f32;
    let active_map_id = project.start_map_id.clone();

    App::new()
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title,
                resolution: (width, height).into(),
                ..default()
            }),
            ..default()
        }))
        .insert_resource(RuntimeState {
            project_dir,
            project,
            active_map_id,
        })
        .add_systems(Startup, setup)
        .add_systems(Update, move_player)
        .run();
    Ok(())
}

#[cfg(not(feature = "native-window"))]
fn run_runtime(project_dir: PathBuf, project: GameProject) -> Result<()> {
    let mode_note = if project.view_mode == ViewMode::Scene3D {
        "3D PBR + nạp mô hình .glb"
    } else {
        "2D / 2.5D Isometric"
    };
    println!(
        "[Bevy Runtime] Đã xác thực xong dự án tại {} ({} tài nguyên, {} bản đồ, chế độ {}). Build với `--features native-window` để mở cửa sổ đồ họa Bevy.",
        project_dir.display(),
        project.assets.len(),
        project.maps.len(),
        mode_note
    );
    Ok(())
}
