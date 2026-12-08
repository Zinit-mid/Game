import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  ActorDef,
  DialogueChoice,
  DialogueTree,
  GameMap,
  GameProject,
  ItemDef,
  QuestDef,
  TileDef,
} from "../types/game";
import type { RuntimeHudState, RuntimeInventorySlot, RuntimeQuestView } from "./engine2d";

export type PlaytestViewMode = "top_down2_d" | "isometric25_d" | "scene3_d";

export interface Runtime3DHudState extends Omit<RuntimeHudState, "viewMode"> {
  viewMode: PlaytestViewMode;
}

const gltfLoader = new GLTFLoader();

/** Builds a crisp Three.js texture cropped from a tileset HTMLImageElement. */
export function buildTileTexture(
  tile: TileDef,
  images: Map<string, HTMLImageElement>
): THREE.Texture | null {
  if (!tile.asset_id) return null;
  const img = images.get(tile.asset_id);
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  const s = Math.max(8, tile.tile_src_size || 32);
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, tile.tile_col * s, tile.tile_row * s, s, s, 0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a stylized 3D Xianxia character/monster/boss mesh, or replaces it asynchronously with a real `.glb` model from asset-core. */
export function createActorMesh3D(
  actor: ActorDef,
  scale: number,
  glbUrls: Map<string, string>,
  mixers?: THREE.AnimationMixer[]
): THREE.Group {
  const root = new THREE.Group();
  const s = Math.max(0.25, scale || 1);

  const placeholder = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(actor.color || "#38bfa9"),
    roughness: 0.45,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(actor.accent_color || "#e8f6f3"),
    roughness: 0.35,
    metalness: 0.25,
  });

  if (actor.role === "monster" || actor.role === "boss") {
    // Stylized wolf/beast silhouette
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55 * s, 0.42 * s, 0.82 * s), bodyMat);
    torso.position.y = 0.44 * s;
    torso.castShadow = true;
    placeholder.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38 * s, 0.34 * s, 0.42 * s), accentMat);
    head.position.set(0, 0.62 * s, 0.46 * s);
    head.castShadow = true;
    placeholder.add(head);

    if (actor.role === "boss") {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.55 * s, 0.72 * s, 24),
        new THREE.MeshBasicMaterial({
          color: 0xf2c14e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.04;
      placeholder.add(aura);
    }
  } else {
    // Stylized Xianxia cultivator (robe + head + flying sword for player)
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.36 * s, 0.88 * s, 10), bodyMat);
    robe.position.y = 0.44 * s;
    robe.castShadow = true;
    placeholder.add(robe);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21 * s, 14, 12), accentMat);
    head.position.y = 1.04 * s;
    head.castShadow = true;
    placeholder.add(head);

    const hair = new THREE.Mesh(
      new THREE.ConeGeometry(0.14 * s, 0.24 * s, 8),
      new THREE.MeshStandardMaterial({ color: actor.role === "npc" ? 0xd9a441 : 0x1a2224 })
    );
    hair.position.y = 1.25 * s;
    placeholder.add(hair);

    if (actor.role === "player") {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.06 * s, 0.06 * s, 0.95 * s),
        new THREE.MeshStandardMaterial({
          color: 0x67e8d6,
          emissive: 0x1f6b60,
          metalness: 0.6,
          roughness: 0.2,
        })
      );
      blade.position.set(0.36 * s, 0.78 * s, 0.28 * s);
      placeholder.add(blade);
    }
  }

  root.add(placeholder);

  // If actor has a real `.glb` model from TruTienDemo/asset-core, load it seamlessly!
  const glbUrl = actor.model_3d_asset_id ? glbUrls.get(actor.model_3d_asset_id) : undefined;
  if (glbUrl && glbUrl.startsWith("data:model/")) {
    gltfLoader.load(
      glbUrl,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const norm = (1.35 * s) / maxDim;
        model.scale.setScalar(norm);
        const boxAfter = new THREE.Box3().setFromObject(model);
        model.position.y -= boxAfter.min.y;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        root.remove(placeholder);
        root.add(model);
        if (mixers && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
          mixers.push(mixer);
        }
      },
      undefined,
      () => {
        // Keep stylized mesh if GLB fails to decode
      }
    );
  }

  return root;
}

/** Builds the 3D terrain + decor geometry for a GameMap. */
function buildMap3DGroup(
  project: GameProject,
  map: GameMap,
  tileById: Map<number, TileDef>,
  images: Map<string, HTMLImageElement>
): { group: THREE.Group; groundPlane: THREE.Mesh } {
  const group = new THREE.Group();
  const halfW = map.width * 0.5;
  const halfH = map.height * 0.5;
  const baseH = Math.max(0.2, project.scene_3d?.ground_tile_height ?? 0.35);

  // Cache materials per tile ID
  const matCache = new Map<number, THREE.MeshStandardMaterial>();
  for (const tile of project.tile_palette) {
    const tex = buildTileTexture(tile, images);
    matCache.set(
      tile.id,
      new THREE.MeshStandardMaterial({
        color: tex ? 0xffffff : new THREE.Color(tile.color),
        map: tex || undefined,
        roughness: tile.kind === "water" ? 0.25 : 0.82,
        metalness: tile.kind === "water" ? 0.2 : 0.05,
      })
    );
  }

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 });
  const coneGeo = new THREE.ConeGeometry(0.45, 1.3, 7);
  const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);

  for (let layerIdx = 0; layerIdx < map.layers.length; layerIdx++) {
    const layer = map.layers[layerIdx];
    if (!layer.visible) continue;
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const tid = layer.cells[y * map.width + x];
        if (tid === 0) continue;
        const def = tileById.get(tid);
        if (!def) continue;
        const mat = matCache.get(tid)!;
        const wx = x + 0.5 - halfW;
        const wz = y + 0.5 - halfH;

        if (layerIdx === 0) {
          const h = Math.max(0.14, baseH + def.elevation * 0.38);
          const mesh = new THREE.Mesh(boxGeo, mat);
          mesh.scale.set(0.99, h, 0.99);
          mesh.position.set(wx, h * 0.5 - baseH, wz);
          mesh.receiveShadow = true;
          group.add(mesh);
        } else if (def.kind === "prop" && def.id === 6) {
          // 3D Pine tree
          const trunk = new THREE.Mesh(boxGeo, trunkMat);
          trunk.scale.set(0.18, 0.55, 0.18);
          trunk.position.set(wx, 0.27, wz);
          trunk.castShadow = true;
          group.add(trunk);

          const foliage = new THREE.Mesh(
            coneGeo,
            new THREE.MeshStandardMaterial({ color: new THREE.Color(def.accent_color), roughness: 0.85 })
          );
          foliage.position.set(wx, 1.05, wz);
          foliage.castShadow = true;
          group.add(foliage);
        } else if (def.kind === "prop" && def.id === 8) {
          // 3D Jade Spirit Crystal
          const crystal = new THREE.Mesh(
            crystalGeo,
            new THREE.MeshStandardMaterial({
              color: 0x5bd6c5,
              emissive: 0x1a5e56,
              roughness: 0.2,
              metalness: 0.3,
            })
          );
          crystal.position.set(wx, 0.65, wz);
          crystal.castShadow = true;
          group.add(crystal);
        } else {
          const h = Math.max(0.55, 0.6 + def.elevation * 0.75);
          const mesh = new THREE.Mesh(boxGeo, mat);
          mesh.scale.set(0.84, h, 0.84);
          mesh.position.set(wx, h * 0.5, wz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
        }
      }
    }
  }

  // Portals
  for (const portal of map.portals) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.06, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0x5bd6c5,
        emissive: 0x249c8c,
        roughness: 0.2,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(portal.x + 0.5 - halfW, 0.12, portal.y + 0.5 - halfH);
    ring.userData.isPortal = true;
    group.add(ring);
  }

  // Invisible raycast plane at Y = 0 for editor picking
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(map.width, map.height),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundPlane.rotation.x = -Math.PI / 2;
  group.add(groundPlane);

  return { group, groundPlane };
}

/** Interactive Three.js 3D Scene Editor Viewport (orbit, zoom, raycast paint & entity selection). */
export class Studio3DEditorViewport {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private groundPlane: THREE.Mesh | null = null;
  private hoverMesh: THREE.Mesh;
  private contentGroup = new THREE.Group();
  private mixers: THREE.AnimationMixer[] = [];
  private clock = new THREE.Clock();
  private rafId = 0;

  private orbitYaw = 0.55;
  private orbitPitch = 0.78;
  private orbitDist = 17.5;
  private draggingOrbit = false;
  private lastMouse = { x: 0, y: 0 };
  private mapWidth = 18;
  private mapHeight = 14;
  private onCellClick?: (cell: { x: number; y: number }) => void;
  private onHoverCell?: (cell: { x: number; y: number } | null) => void;

  constructor(
    container: HTMLElement,
    onCellClick?: (cell: { x: number; y: number }) => void,
    onHoverCell?: (cell: { x: number; y: number } | null) => void
  ) {
    this.container = container;
    this.onCellClick = onCellClick;
    this.onHoverCell = onHoverCell;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 720, container.clientHeight || 480);
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#101918");
    this.scene.fog = new THREE.FogExp2("#101918", 0.018);

    this.camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 720) / Math.max(1, container.clientHeight || 480),
      0.1,
      120
    );

    const hemi = new THREE.HemisphereLight(0xd9f5ee, 0x1a2624, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3d6, 1.35);
    sun.position.set(12, 20, 10);
    sun.castShadow = true;
    this.scene.add(sun);

    this.hoverMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.08, 1.02),
      new THREE.MeshBasicMaterial({ color: 0x38bfa9, transparent: true, opacity: 0.45 })
    );
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);
    this.scene.add(this.contentGroup);

    const dom = this.renderer.domElement;
    dom.addEventListener("mousedown", this.handleMouseDown);
    dom.addEventListener("mousemove", this.handleMouseMove);
    window.addEventListener("mouseup", this.handleMouseUp);
    dom.addEventListener("wheel", this.handleWheel, { passive: false });
    dom.addEventListener("contextmenu", this.preventContext);

    this.updateCamera();
    this.animate();
  }

  public syncScene(
    project: GameProject,
    map: GameMap,
    selectedEntityId: string | null,
    images: Map<string, HTMLImageElement>,
    glbUrls: Map<string, string>
  ): void {
    this.mapWidth = map.width;
    this.mapHeight = map.height;
    this.orbitPitch = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(project.scene_3d?.camera_pitch_deg ?? 46, 20, 80)
    );
    this.orbitDist = THREE.MathUtils.clamp((project.scene_3d?.camera_distance ?? 13.5) + 4, 8, 36);
    this.scene.background = new THREE.Color(project.scene_3d?.fog_color || "#101918");
    this.scene.fog = new THREE.FogExp2(
      project.scene_3d?.fog_color || "#101918",
      project.scene_3d?.fog_density ?? 0.018
    );

    this.contentGroup.clear();
    this.mixers = [];

    const tileById = new Map(project.tile_palette.map((t) => [t.id, t]));
    const actorById = new Map(project.actors.map((a) => [a.id, a]));
    const { group, groundPlane } = buildMap3DGroup(project, map, tileById, images);
    this.groundPlane = groundPlane;
    this.contentGroup.add(group);

    const halfW = map.width * 0.5;
    const halfH = map.height * 0.5;

    // Spawn beacon
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.12, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bfa9 })
    );
    beacon.position.set(map.spawn_x - halfW, 0.06, map.spawn_y - halfH);
    this.contentGroup.add(beacon);

    // Entities
    for (const ent of map.entities) {
      const actor = actorById.get(ent.actor_id);
      if (!actor) continue;
      const mesh = createActorMesh3D(actor, ent.model_scale || 1, glbUrls, this.mixers);
      mesh.position.set(ent.x - halfW, ent.z || 0, ent.y - halfH);
      mesh.rotation.y = ent.model_rotation_y || 0;
      if (ent.id === selectedEntityId) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.52, 0.66, 24),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        mesh.add(ring);
      }
      this.contentGroup.add(mesh);
    }

    this.resize();
    this.updateCamera();
  }

  public resize(): void {
    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 480;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener("mousedown", this.handleMouseDown);
    dom.removeEventListener("mousemove", this.handleMouseMove);
    window.removeEventListener("mouseup", this.handleMouseUp);
    dom.removeEventListener("wheel", this.handleWheel);
    dom.removeEventListener("contextmenu", this.preventContext);
    this.renderer.dispose();
  }

  private preventContext = (e: MouseEvent) => e.preventDefault();

  private pickCell(e: MouseEvent): { x: number; y: number } | null {
    if (!this.groundPlane) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.groundPlane, false);
    if (hits.length === 0) return null;
    const pt = hits[0].point;
    const gx = Math.floor(pt.x + this.mapWidth * 0.5);
    const gy = Math.floor(pt.z + this.mapHeight * 0.5);
    if (gx < 0 || gy < 0 || gx >= this.mapWidth || gy >= this.mapHeight) return null;
    return { x: gx, y: gy };
  }

  private handleMouseDown = (e: MouseEvent) => {
    if (e.button === 2 || e.shiftKey) {
      this.draggingOrbit = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      return;
    }
    const cell = this.pickCell(e);
    if (cell) this.onCellClick?.(cell);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.draggingOrbit) {
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.3, 1.42);
      this.updateCamera();
      return;
    }
    const cell = this.pickCell(e);
    this.onHoverCell?.(cell);
    if (cell) {
      this.hoverMesh.visible = true;
      this.hoverMesh.position.set(
        cell.x + 0.5 - this.mapWidth * 0.5,
        0.06,
        cell.y + 0.5 - this.mapHeight * 0.5
      );
    } else {
      this.hoverMesh.visible = false;
    }
  };

  private handleMouseUp = () => {
    this.draggingOrbit = false;
  };

  private handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.012, 7, 36);
    this.updateCamera();
  };

  private updateCamera(): void {
    const x = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const y = Math.sin(this.orbitPitch) * this.orbitDist;
    const z = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, 0, 0);
  }

  private animate = () => {
    const dt = Math.min(0.05, this.clock.getDelta());
    for (const m of this.mixers) m.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.animate);
  };
}

/** Playable Three.js 3D ARPG Runtime (WASD + 3D skills + GLB models + branching NPC dialogues + quests + inventory). */
export class Studio3DPlaytestRuntime {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private project: GameProject;
  private tileById: Map<number, TileDef>;
  private actorById: Map<string, ActorDef>;
  private mapById: Map<string, GameMap>;
  private itemById: Map<string, ItemDef>;
  private questById: Map<string, QuestDef>;
  private dialogueById: Map<string, DialogueTree>;
  private images: Map<string, HTMLImageElement>;
  private glbUrls: Map<string, string>;
  private onHud?: (hud: Runtime3DHudState) => void;

  private worldGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private playerMesh!: THREE.Group;
  private mixers: THREE.AnimationMixer[] = [];
  private currentMap: GameMap;
  private playerDef: ActorDef;
  private keys = new Set<string>();
  private rafId = 0;
  private clock = new THREE.Clock();
  private portalLock = 0.5;
  private muted = false;
  private audioCtx: AudioContext | null = null;

  private player = {
    x: 4.5,
    y: 7.5,
    dx: 0,
    dy: 1,
    hp: 160,
    maxHp: 160,
    mp: 90,
    maxMp: 90,
    bonusAtk: 0,
    bonusDef: 0,
    exp: 0,
    level: 1,
    attackCd: 0,
    skillCd: 0,
    healCd: 0,
    aoeCd: 0,
  };

  private inventory: Array<{ itemId: string; qty: number }> = [];
  private quests: Array<{ questId: string; progress: number; completed: boolean }> = [];
  private entities: Array<{
    id: string;
    actorId: string;
    name: string;
    role: ActorDef["role"];
    x: number;
    y: number;
    homeX: number;
    homeY: number;
    hp: number;
    maxHp: number;
    attack: number;
    defense: number;
    speed: number;
    range: number;
    expReward: number;
    dialogue: string[];
    dialogueTreeId: string | null;
    attackCd: number;
    respawnTimer: number;
    respawnSeconds: number;
    alive: boolean;
    mesh: THREE.Group;
  }> = [];

  private projectiles: Array<{ x: number; y: number; vx: number; vy: number; dmg: number; life: number; mesh: THREE.Mesh }> = [];
  private fxMeshes: Array<{ mesh: THREE.Object3D; life: number; expand?: number }> = [];
  private activeDialogue:
    | { mode: "tree"; tree: DialogueTree; nodeId: string }
    | { mode: "lines"; speaker: string; lines: string[]; index: number }
    | null = null;

  constructor(
    container: HTMLElement,
    project: GameProject,
    images: Map<string, HTMLImageElement>,
    glbUrls: Map<string, string>,
    onHud?: (hud: Runtime3DHudState) => void
  ) {
    this.container = container;
    this.project = project;
    this.images = images;
    this.glbUrls = glbUrls;
    this.onHud = onHud;

    this.tileById = new Map(project.tile_palette.map((t) => [t.id, t]));
    this.actorById = new Map(project.actors.map((a) => [a.id, a]));
    this.mapById = new Map(project.maps.map((m) => [m.id, m]));
    this.itemById = new Map((project.items || []).map((i) => [i.id, i]));
    this.questById = new Map((project.quests || []).map((q) => [q.id, q]));
    this.dialogueById = new Map((project.dialogues || []).map((d) => [d.id, d]));
    this.currentMap = this.mapById.get(project.start_map_id) || project.maps[0];
    this.playerDef = this.actorById.get(project.player_actor_id) || project.actors[0];

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 1040, container.clientHeight || 520);
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(project.scene_3d?.fog_color || "#111b19");
    this.scene.fog = new THREE.FogExp2(
      project.scene_3d?.fog_color || "#111b19",
      project.scene_3d?.fog_density ?? 0.022
    );

    this.camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 1040) / Math.max(1, container.clientHeight || 520),
      0.1,
      100
    );

    this.scene.add(new THREE.HemisphereLight(0xd9f5ee, 0x1a2624, 0.95));
    const sun = new THREE.DirectionalLight(new THREE.Color(project.scene_3d?.sun_color || "#fff3d6"), 1.35);
    sun.position.set(14, 22, 12);
    sun.castShadow = true;
    this.scene.add(sun);

    this.scene.add(this.worldGroup);
    this.scene.add(this.fxGroup);

    this.reset();
  }

  public start(): void {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    this.clock.start();
    this.loop();
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    this.renderer.dispose();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.emitHud();
  }

  public reset(): void {
    this.currentMap = this.mapById.get(this.project.start_map_id) || this.project.maps[0];
    this.player = {
      x: this.currentMap.spawn_x,
      y: this.currentMap.spawn_y,
      dx: 0,
      dy: 1,
      hp: this.playerDef.stats.max_hp,
      maxHp: this.playerDef.stats.max_hp,
      mp: this.playerDef.stats.max_mp,
      maxMp: this.playerDef.stats.max_mp,
      bonusAtk: 0,
      bonusDef: 0,
      exp: 0,
      level: 1,
      attackCd: 0,
      skillCd: 0,
      healCd: 0,
      aoeCd: 0,
    };
    this.inventory = [
      ...(this.itemById.has("item_hp_pill") ? [{ itemId: "item_hp_pill", qty: 2 }] : []),
      ...(this.itemById.has("item_mp_pill") ? [{ itemId: "item_mp_pill", qty: 1 }] : []),
    ];
    this.quests = [];
    this.activeDialogue = null;
    this.rebuildMapScene();
    this.emitHud();
  }

  private rebuildMapScene(): void {
    this.worldGroup.clear();
    this.fxGroup.clear();
    this.mixers = [];
    this.projectiles = [];
    this.fxMeshes = [];

    const { group } = buildMap3DGroup(this.project, this.currentMap, this.tileById, this.images);
    this.worldGroup.add(group);

    const halfW = this.currentMap.width * 0.5;
    const halfH = this.currentMap.height * 0.5;

    this.playerMesh = createActorMesh3D(this.playerDef, 1, this.glbUrls, this.mixers);
    this.playerMesh.position.set(this.player.x - halfW, 0, this.player.y - halfH);
    this.worldGroup.add(this.playerMesh);

    this.entities = this.currentMap.entities.map((e) => {
      const def = this.actorById.get(e.actor_id) || this.playerDef;
      const mesh = createActorMesh3D(def, e.model_scale || 1, this.glbUrls, this.mixers);
      mesh.position.set(e.x - halfW, e.z || 0, e.y - halfH);
      this.worldGroup.add(mesh);
      return {
        id: e.id,
        actorId: e.actor_id,
        name: e.name || def.name,
        role: def.role,
        x: e.x,
        y: e.y,
        homeX: e.x,
        homeY: e.y,
        hp: def.stats.max_hp,
        maxHp: def.stats.max_hp,
        attack: def.stats.attack,
        defense: def.stats.defense,
        speed: def.stats.move_speed,
        range: def.stats.attack_range,
        expReward: def.stats.exp_reward,
        dialogue: e.dialogue.length ? e.dialogue : def.default_dialogue,
        dialogueTreeId: e.dialogue_tree_id || null,
        attackCd: 0,
        respawnTimer: 0,
        respawnSeconds: e.respawn_seconds || 12,
        alive: true,
        mesh,
      };
    });
  }

  private playTone(freq: number, duration = 0.13, type: OscillatorType = "triangle", volume = 0.05) {
    if (this.muted) return;
    try {
      this.audioCtx = this.audioCtx || new AudioContext();
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch {
      // ignore
    }
  }

  private totalAtk(): number {
    return (this.playerDef.stats.attack || 20) + this.player.bonusAtk;
  }

  private isSolid(x: number, y: number): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.currentMap.width || ty >= this.currentMap.height) return true;
    for (const layer of this.currentMap.layers) {
      if (!layer.visible) continue;
      const tid = layer.cells[ty * this.currentMap.width + tx] || 0;
      if (tid === 0) continue;
      const def = this.tileById.get(tid);
      if (def && def.solid) return true;
    }
    return false;
  }

  private spawnFxRing(wx: number, wy: number, color: number, radius: number, life = 0.3): void {
    const halfW = this.currentMap.width * 0.5;
    const halfH = this.currentMap.height * 0.5;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.55, radius, 28),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx - halfW, 0.25, wy - halfH);
    this.fxGroup.add(ring);
    this.fxMeshes.push({ mesh: ring, life, expand: 1.8 });
  }

  public useItemSlot(index: number): void {
    const slot = this.inventory[index];
    if (!slot || slot.qty <= 0) return;
    const def = this.itemById.get(slot.itemId);
    if (!def) return;
    const p = this.player;
    if (def.kind === "weapon" || def.kind === "armor") {
      p.bonusAtk += def.attack_bonus;
      p.bonusDef += def.defense_bonus;
      slot.qty -= 1;
      this.spawnFxRing(p.x, p.y, 0x5bd6c5, 0.9, 0.45);
      this.playTone(540, 0.16, "sine", 0.06);
    } else {
      if (def.hp_restore > 0) p.hp = Math.min(p.maxHp, p.hp + def.hp_restore);
      if (def.mp_restore > 0) p.mp = Math.min(p.maxMp, p.mp + def.mp_restore);
      slot.qty -= 1;
      this.spawnFxRing(p.x, p.y, 0x69db7c, 0.85, 0.4);
      this.playTone(460, 0.14, "sine", 0.06);
    }
    this.inventory = this.inventory.filter((s) => s.qty > 0);
    this.emitHud();
  }

  public triggerAttack(): void {
    const p = this.player;
    if (p.attackCd > 0) return;
    p.attackCd = this.playerDef.stats.attack_cooldown || 0.45;
    const range = this.playerDef.stats.attack_range || 1.8;
    const hitX = p.x + p.dx * 1.05;
    const hitY = p.y + p.dy * 1.05;
    this.spawnFxRing(hitX, hitY, 0xe6c36a, range * 0.65, 0.22);
    this.playTone(280, 0.09, "sawtooth", 0.04);
    for (const ent of this.entities) {
      if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
      if (Math.hypot(ent.x - hitX, ent.y - hitY) <= range) {
        this.damageEntity(ent, Math.max(4, this.totalAtk() - Math.floor(ent.defense * 0.4)));
      }
    }
  }

  public triggerSkill(): void {
    const p = this.player;
    if (p.skillCd > 0 || p.mp < 12) return;
    p.mp -= 12;
    p.skillCd = 1.6;
    this.playTone(540, 0.14, "triangle", 0.05);
    const halfW = this.currentMap.width * 0.5;
    const halfH = this.currentMap.height * 0.5;
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.9, 6),
      new THREE.MeshBasicMaterial({ color: 0x5bd6c5 })
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.rotation.z = -Math.atan2(p.dx, p.dy);
    mesh.position.set(p.x - halfW, 0.7, p.y - halfH);
    this.fxGroup.add(mesh);
    this.projectiles.push({
      x: p.x + p.dx * 0.4,
      y: p.y + p.dy * 0.4,
      vx: p.dx * 9.5,
      vy: p.dy * 9.5,
      dmg: Math.round(this.totalAtk() * 1.8),
      life: 0.72,
      mesh,
    });
    this.emitHud();
  }

  public triggerAreaNova(): void {
    const p = this.player;
    if (p.aoeCd > 0 || p.mp < 24) return;
    p.mp -= 24;
    p.aoeCd = 3.8;
    this.spawnFxRing(p.x, p.y, 0xf2c14e, 2.4, 0.38);
    // 3D lightning pillar
    const halfW = this.currentMap.width * 0.5;
    const halfH = this.currentMap.height * 0.5;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.7, 5.5, 10),
      new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.55 })
    );
    pillar.position.set(p.x - halfW, 2.75, p.y - halfH);
    this.fxGroup.add(pillar);
    this.fxMeshes.push({ mesh: pillar, life: 0.3 });

    this.playTone(190, 0.24, "sawtooth", 0.06);
    for (const ent of this.entities) {
      if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
      if (Math.hypot(ent.x - p.x, ent.y - p.y) <= 3.1) {
        this.damageEntity(ent, Math.round(this.totalAtk() * 2.3));
      }
    }
    this.emitHud();
  }

  public triggerHeal(): void {
    const p = this.player;
    if (p.healCd > 0 || p.mp < 18) return;
    p.mp -= 18;
    p.healCd = 4.2;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
    this.spawnFxRing(p.x, p.y, 0x69db7c, 1.15, 0.45);
    this.playTone(480, 0.18, "sine", 0.06);
    this.emitHud();
  }

  public chooseDialogueOption(choiceIdx: number): void {
    const dlg = this.activeDialogue;
    if (!dlg || dlg.mode !== "tree") return;
    const node = dlg.tree.nodes.find((n) => n.id === dlg.nodeId);
    if (!node) {
      this.activeDialogue = null;
      this.emitHud();
      return;
    }
    const ch = node.choices[choiceIdx];
    if (!ch) return;
    if (ch.grant_quest_id && this.questById.has(ch.grant_quest_id)) {
      if (!this.quests.some((q) => q.questId === ch.grant_quest_id)) {
        this.quests.push({ questId: ch.grant_quest_id, progress: 0, completed: false });
      }
    }
    if (ch.give_item_id && this.itemById.has(ch.give_item_id)) {
      const slot = this.inventory.find((s) => s.itemId === ch.give_item_id);
      if (slot) slot.qty += 1;
      else this.inventory.push({ itemId: ch.give_item_id, qty: 1 });
    }
    this.activeDialogue = ch.next_node_id
      ? { mode: "tree", tree: dlg.tree, nodeId: ch.next_node_id }
      : null;
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.activeDialogue) {
      if (this.activeDialogue.mode === "tree") this.chooseDialogueOption(0);
      else {
        this.activeDialogue.index += 1;
        if (this.activeDialogue.index >= this.activeDialogue.lines.length) this.activeDialogue = null;
        this.emitHud();
      }
      return;
    }
    const p = this.player;
    for (const ent of this.entities) {
      if (!ent.alive || ent.role !== "npc") continue;
      if (Math.hypot(ent.x - p.x, ent.y - p.y) <= 2.5) {
        const tree = ent.dialogueTreeId ? this.dialogueById.get(ent.dialogueTreeId) : undefined;
        if (tree) {
          this.activeDialogue = { mode: "tree", tree, nodeId: tree.start_node_id };
          this.emitHud();
          return;
        }
        if (ent.dialogue.length) {
          this.activeDialogue = { mode: "lines", speaker: ent.name, lines: ent.dialogue, index: 0 };
          this.emitHud();
          return;
        }
      }
    }
  }

  private damageEntity(ent: (typeof this.entities)[number], dmg: number): void {
    ent.hp -= dmg;
    this.spawnFxRing(ent.x, ent.y, 0xff6b6b, 0.55, 0.18);
    if (ent.hp <= 0) {
      ent.alive = false;
      ent.mesh.visible = false;
      ent.respawnTimer = ent.respawnSeconds;
      this.player.exp += ent.expReward;
      while (this.player.exp >= this.player.level * 100) {
        this.player.exp -= this.player.level * 100;
        this.player.level += 1;
        this.player.maxHp += 25;
        this.player.hp = this.player.maxHp;
      }
      for (const q of this.quests) {
        if (q.completed) continue;
        const def = this.questById.get(q.questId);
        if (def && def.objective_kind === "kill_actor" && def.target_id === ent.actorId) {
          q.progress += 1;
          if (q.progress >= def.target_count) {
            q.completed = true;
            this.player.exp += def.reward_exp;
            if (def.reward_item_id && this.itemById.has(def.reward_item_id)) {
              const slot = this.inventory.find((s) => s.itemId === def.reward_item_id);
              if (slot) slot.qty += 1;
              else this.inventory.push({ itemId: def.reward_item_id, qty: 1 });
            }
          }
        }
      }
      this.emitHud();
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (this.activeDialogue?.mode === "tree" && ["1", "2", "3", "4"].includes(k)) {
      this.chooseDialogueOption(Number(k) - 1);
      return;
    }
    if (!this.activeDialogue && ["1", "2", "3"].includes(k)) {
      this.useItemSlot(Number(k) - 1);
      return;
    }
    if (k === " " || k === "j") this.triggerAttack();
    if (k === "k") this.triggerSkill();
    if (k === "l") this.triggerHeal();
    if (k === "u") this.triggerAreaNova();
    if (k === "e") this.triggerInteract();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private emitHud(): void {
    let dialogueSpeaker: string | null = null;
    let dialogueText: string | null = null;
    let dialogueChoices: DialogueChoice[] = [];

    const dlg = this.activeDialogue;
    if (dlg) {
      if (dlg.mode === "tree") {
        const node = dlg.tree.nodes.find((n) => n.id === dlg.nodeId);
        if (node) {
          dialogueSpeaker = node.speaker;
          dialogueText = node.text;
          dialogueChoices = node.choices;
        }
      } else {
        dialogueSpeaker = dlg.speaker;
        dialogueText = dlg.lines[dlg.index] ?? null;
      }
    }

    this.onHud?.({
      mapName: this.currentMap.name,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      mp: Math.round(this.player.mp),
      maxMp: this.player.maxMp,
      atk: this.totalAtk(),
      level: this.player.level,
      exp: this.player.exp,
      viewMode: "scene3_d",
      dialogueSpeaker,
      dialogueText,
      dialogueChoices,
      quests: this.quests
        .map((q) => {
          const def = this.questById.get(q.questId);
          return def
            ? { questId: q.questId, title: def.title, progress: q.progress, targetCount: def.target_count, completed: q.completed }
            : null;
        })
        .filter((x): x is RuntimeQuestView => x !== null),
      inventory: this.inventory
        .map((s) => {
          const def = this.itemById.get(s.itemId);
          return def ? { itemId: s.itemId, name: def.name, qty: s.qty, kind: def.kind } : null;
        })
        .filter((x): x is RuntimeInventorySlot => x !== null),
      muted: this.muted,
    });
  }

  private loop = () => {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    for (const m of this.mixers) m.update(dt);

    const p = this.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.healCd = Math.max(0, p.healCd - dt);
    p.aoeCd = Math.max(0, p.aoeCd - dt);
    p.mp = Math.min(p.maxMp, p.mp + dt * 4.5);
    this.portalLock = Math.max(0, this.portalLock - dt);

    const halfW = this.currentMap.width * 0.5;
    const halfH = this.currentMap.height * 0.5;

    let ix = 0;
    let iy = 0;
    if (!this.activeDialogue) {
      if (this.keys.has("w") || this.keys.has("arrowup")) iy -= 1;
      if (this.keys.has("s") || this.keys.has("arrowdown")) iy += 1;
      if (this.keys.has("a") || this.keys.has("arrowleft")) ix -= 1;
      if (this.keys.has("d") || this.keys.has("arrowright")) ix += 1;
    }

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy) || 1;
      const mx = ix / len;
      const my = iy / len;
      p.dx = mx;
      p.dy = my;
      const step = (this.playerDef.stats.move_speed || 4.4) * dt;
      const nx = p.x + mx * step;
      const ny = p.y + my * step;
      if (!this.isSolid(nx, p.y)) p.x = nx;
      if (!this.isSolid(p.x, ny)) p.y = ny;
      this.playerMesh.rotation.y = Math.atan2(mx, my);
    }

    this.playerMesh.position.set(p.x - halfW, 0, p.y - halfH);

    // Portals
    if (this.portalLock <= 0) {
      for (const portal of this.currentMap.portals) {
        if (Math.hypot(p.x - (portal.x + 0.5), p.y - (portal.y + 0.5)) < 0.72) {
          const next = this.mapById.get(portal.target_map_id);
          if (next) {
            this.currentMap = next;
            p.x = portal.target_x;
            p.y = portal.target_y;
            this.portalLock = 0.7;
            this.rebuildMapScene();
            this.emitHud();
            return;
          }
        }
      }
    }

    // Entities AI
    for (const ent of this.entities) {
      if (!ent.alive) {
        ent.respawnTimer -= dt;
        if (ent.respawnTimer <= 0) {
          ent.alive = true;
          ent.hp = ent.maxHp;
          ent.x = ent.homeX;
          ent.y = ent.homeY;
          ent.mesh.visible = true;
        }
        continue;
      }
      ent.attackCd = Math.max(0, ent.attackCd - dt);
      if (ent.role === "monster" || ent.role === "boss") {
        const dist = Math.hypot(p.x - ent.x, p.y - ent.y);
        if (dist < 5.0 && dist > ent.range * 0.75) {
          const vx = (p.x - ent.x) / dist;
          const vy = (p.y - ent.y) / dist;
          const nx = ent.x + vx * ent.speed * dt;
          const ny = ent.y + vy * ent.speed * dt;
          if (!this.isSolid(nx, ent.y)) ent.x = nx;
          if (!this.isSolid(ent.x, ny)) ent.y = ny;
          ent.mesh.rotation.y = Math.atan2(vx, vy);
        } else if (dist <= ent.range && ent.attackCd <= 0) {
          ent.attackCd = 1.1;
          const dmg = Math.max(2, ent.attack - Math.floor((this.playerDef.stats.defense + p.bonusDef) * 0.5));
          p.hp -= dmg;
          this.spawnFxRing(p.x, p.y, 0xff6b6b, 0.55, 0.16);
          this.emitHud();
          if (p.hp <= 0) {
            this.reset();
            return;
          }
        }
      }
      ent.mesh.position.set(ent.x - halfW, 0, ent.y - halfH);
    }

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      pr.mesh.position.set(pr.x - halfW, 0.7, pr.y - halfH);
      let hit = this.isSolid(pr.x, pr.y);
      if (!hit) {
        for (const ent of this.entities) {
          if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
          if (Math.hypot(ent.x - pr.x, ent.y - pr.y) < 0.75) {
            this.damageEntity(ent, pr.dmg);
            hit = true;
            break;
          }
        }
      }
      if (hit || pr.life <= 0) {
        this.fxGroup.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // FX rings
    for (let i = this.fxMeshes.length - 1; i >= 0; i--) {
      const fx = this.fxMeshes[i];
      fx.life -= dt;
      if (fx.expand) fx.mesh.scale.addScalar(dt * fx.expand);
      if (fx.life <= 0) {
        this.fxGroup.remove(fx.mesh);
        this.fxMeshes.splice(i, 1);
      }
    }

    // Third-person follow camera
    const pitch = THREE.MathUtils.degToRad(this.project.scene_3d?.camera_pitch_deg ?? 46);
    const dist = Math.max(6, this.project.scene_3d?.camera_distance ?? 13.5);
    const px = p.x - halfW;
    const pz = p.y - halfH;
    this.camera.position.set(px, dist * Math.sin(pitch), pz + dist * Math.cos(pitch));
    this.camera.lookAt(px, 0.5, pz);
  }
}
