import drawTerrain from "./terrain.js";
import type {
  ActorDef,
  DialogueChoice,
  DialogueTree,
  DirectionalSpriteConfig,
  GameMap,
  GameProject,
  ItemDef,
  QuestDef,
  TileDef,
} from "../types/game";

export interface RuntimeQuestView {
  questId: string;
  title: string;
  progress: number;
  targetCount: number;
  completed: boolean;
}

export interface RuntimeInventorySlot {
  itemId: string;
  name: string;
  qty: number;
  kind: ItemDef["kind"];
}

export interface RuntimeHudState {
  mapName: string;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  level: number;
  exp: number;
  viewMode: "top_down2_d" | "isometric25_d";
  dialogueSpeaker: string | null;
  dialogueText: string | null;
  dialogueChoices: DialogueChoice[];
  quests: RuntimeQuestView[];
  inventory: RuntimeInventorySlot[];
  muted: boolean;
}

interface LiveEntity {
  id: string;
  actorId: string;
  name: string;
  role: ActorDef["role"];
  color: string;
  accent: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  facing: number;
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
  sprite: DirectionalSpriteConfig;
  alive: boolean;
  animTime: number;
}

export class StudioGameRuntime {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private project: GameProject;
  private tileById: Map<number, TileDef>;
  private actorById: Map<string, ActorDef>;
  private mapById: Map<string, GameMap>;
  private itemById: Map<string, ItemDef>;
  private questById: Map<string, QuestDef>;
  private dialogueById: Map<string, DialogueTree>;
  private images: Map<string, HTMLImageElement>;
  private onHud?: (hud: RuntimeHudState) => void;

  private audioCtx: AudioContext | null = null;
  private muted = false;
  private viewMode: "top_down2_d" | "isometric25_d";
  private currentMap: GameMap;
  private playerDef: ActorDef;
  private keys = new Set<string>();
  private rafId = 0;
  private lastTime = 0;
  private time = 0;
  private portalLock = 0.4;

  private player = {
    x: 4.5,
    y: 7.5,
    dx: 0,
    dy: 1,
    facing: 4,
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
    animTime: 0,
    moving: false,
  };

  private inventory: Array<{ itemId: string; qty: number }> = [];
  private quests: Array<{ questId: string; progress: number; completed: boolean }> = [];
  private entities: LiveEntity[] = [];
  private projectiles: Array<{ x: number; y: number; vx: number; vy: number; dmg: number; life: number; color: string }> = [];
  private slashes: Array<{ x: number; y: number; r: number; color: string; life: number }> = [];
  private floatTexts: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
  private activeDialogue:
    | { mode: "tree"; tree: DialogueTree; nodeId: string }
    | { mode: "lines"; speaker: string; lines: string[]; index: number }
    | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    project: GameProject,
    assetImages: Map<string, HTMLImageElement>,
    onHud?: (hud: RuntimeHudState) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không khởi tạo được Canvas 2D context");
    this.ctx = ctx;
    this.project = project;
    this.images = assetImages;
    this.onHud = onHud;

    this.tileById = new Map(project.tile_palette.map((t) => [t.id, t]));
    this.actorById = new Map(project.actors.map((a) => [a.id, a]));
    this.mapById = new Map(project.maps.map((m) => [m.id, m]));
    this.itemById = new Map((project.items || []).map((i) => [i.id, i]));
    this.questById = new Map((project.quests || []).map((q) => [q.id, q]));
    this.dialogueById = new Map((project.dialogues || []).map((d) => [d.id, d]));
    this.viewMode = project.view_mode === "top_down2_d" ? "top_down2_d" : "isometric25_d";
    this.currentMap = this.mapById.get(project.start_map_id) || project.maps[0];
    this.playerDef = this.actorById.get(project.player_actor_id) || project.actors[0];

    this.reset();
  }

  public start(): void {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.emitHud();
  }

  public setViewMode(mode: "top_down2_d" | "isometric25_d"): void {
    this.viewMode = mode;
    this.emitHud();
  }

  public reset(): void {
    this.currentMap = this.mapById.get(this.project.start_map_id) || this.project.maps[0];
    this.player = {
      x: this.currentMap.spawn_x,
      y: this.currentMap.spawn_y,
      dx: 0,
      dy: 1,
      facing: 4,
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
      animTime: 0,
      moving: false,
    };
    this.inventory = [
      ...(this.itemById.has("item_hp_pill") ? [{ itemId: "item_hp_pill", qty: 2 }] : []),
      ...(this.itemById.has("item_mp_pill") ? [{ itemId: "item_mp_pill", qty: 1 }] : []),
    ];
    this.quests = [];
    this.entities = this.spawnEntities(this.currentMap);
    this.projectiles = [];
    this.slashes = [];
    this.floatTexts = [];
    this.activeDialogue = null;
    this.portalLock = 0.4;
    this.emitHud();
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
      // Ignore autoplay restrictions
    }
  }

  private totalAtk(): number {
    return (this.playerDef.stats.attack || 20) + this.player.bonusAtk;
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
      this.floatTexts.push({ x: p.x, y: p.y - 0.8, text: `Trang bị ${def.name}!`, color: "#5bd6c5", life: 1.0 });
      this.playTone(540, 0.18, "sine", 0.07);
    } else {
      if (def.hp_restore > 0) p.hp = Math.min(p.maxHp, p.hp + def.hp_restore);
      if (def.mp_restore > 0) p.mp = Math.min(p.maxMp, p.mp + def.mp_restore);
      slot.qty -= 1;
      this.floatTexts.push({ x: p.x, y: p.y - 0.8, text: `Dùng ${def.name}`, color: "#69db7c", life: 0.9 });
      this.playTone(460, 0.14, "sine", 0.06);
    }
    this.inventory = this.inventory.filter((s) => s.qty > 0);
    this.emitHud();
  }

  private addItem(itemId: string): void {
    const def = this.itemById.get(itemId);
    if (!def) return;
    const existing = this.inventory.find((s) => s.itemId === itemId);
    if (existing) existing.qty += 1;
    else this.inventory.push({ itemId, qty: 1 });
    this.floatTexts.push({ x: this.player.x, y: this.player.y - 0.85, text: `+1 ${def.name}`, color: "#f2c14e", life: 1.0 });
  }

  private acceptQuest(questId: string): void {
    const def = this.questById.get(questId);
    if (!def || this.quests.some((q) => q.questId === questId)) return;
    this.quests.push({ questId, progress: 0, completed: false });
    this.floatTexts.push({ x: this.player.x, y: this.player.y - 1.0, text: `Nhận NV: ${def.title}`, color: "#67d8c5", life: 1.1 });
    this.playTone(620, 0.2, "triangle", 0.07);
  }

  private advanceKillQuests(actorId: string): void {
    for (const q of this.quests) {
      if (q.completed) continue;
      const def = this.questById.get(q.questId);
      if (!def || def.objective_kind !== "kill_actor" || def.target_id !== actorId) continue;
      q.progress += 1;
      if (q.progress >= def.target_count) {
        q.completed = true;
        this.grantExp(def.reward_exp);
        if (def.reward_item_id) this.addItem(def.reward_item_id);
        this.floatTexts.push({ x: this.player.x, y: this.player.y - 1.25, text: `Hoàn thành: ${def.title}!`, color: "#69db7c", life: 1.3 });
        this.playTone(760, 0.28, "triangle", 0.08);
      }
    }
  }

  private grantExp(amount: number): void {
    this.player.exp += amount;
    while (this.player.exp >= this.player.level * 100) {
      this.player.exp -= this.player.level * 100;
      this.player.level += 1;
      this.player.maxHp += 25;
      this.player.hp = this.player.maxHp;
      this.floatTexts.push({ x: this.player.x, y: this.player.y - 1.1, text: `LÊN CẤP ${this.player.level}!`, color: "#69db7c", life: 1.1 });
    }
  }

  public triggerAttack(): void {
    const p = this.player;
    if (p.attackCd > 0) return;
    p.attackCd = this.playerDef.stats.attack_cooldown || 0.45;
    const range = this.playerDef.stats.attack_range || 1.8;
    const hitX = p.x + p.dx * 1.05;
    const hitY = p.y + p.dy * 1.05;
    this.slashes.push({ x: hitX, y: hitY, r: range * 0.6, color: "#e6c36a", life: 0.22 });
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
    this.projectiles.push({
      x: p.x + p.dx * 0.4,
      y: p.y + p.dy * 0.4,
      vx: p.dx * 9.5,
      vy: p.dy * 9.5,
      dmg: Math.round(this.totalAtk() * 1.8),
      life: 0.72,
      color: "#5bd6c5",
    });
    this.emitHud();
  }

  public triggerAreaNova(): void {
    const p = this.player;
    if (p.aoeCd > 0 || p.mp < 24) return;
    p.mp -= 24;
    p.aoeCd = 3.8;
    this.slashes.push({ x: p.x, y: p.y, r: 2.8, color: "#f2c14e", life: 0.35 });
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
    const gain = Math.round(p.maxHp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + gain);
    this.floatTexts.push({ x: p.x, y: p.y - 0.5, text: `+${gain} HP`, color: "#69db7c", life: 0.9 });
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
    if (ch.grant_quest_id) this.acceptQuest(ch.grant_quest_id);
    if (ch.give_item_id) this.addItem(ch.give_item_id);
    if (ch.next_node_id) {
      this.activeDialogue = { mode: "tree", tree: dlg.tree, nodeId: ch.next_node_id };
    } else {
      this.activeDialogue = null;
    }
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.activeDialogue) {
      if (this.activeDialogue.mode === "tree") {
        this.chooseDialogueOption(0);
      } else {
        this.activeDialogue.index += 1;
        if (this.activeDialogue.index >= this.activeDialogue.lines.length) {
          this.activeDialogue = null;
        }
        this.emitHud();
      }
      return;
    }
    const p = this.player;
    for (const ent of this.entities) {
      if (!ent.alive || ent.role !== "npc") continue;
      if (Math.hypot(ent.x - p.x, ent.y - p.y) <= 2.4) {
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

  private spawnEntities(map: GameMap): LiveEntity[] {
    return map.entities.map((e) => {
      const def = this.actorById.get(e.actor_id) || this.playerDef;
      return {
        id: e.id,
        actorId: e.actor_id,
        name: e.name || def.name,
        role: def.role,
        color: def.color,
        accent: def.accent_color,
        x: e.x,
        y: e.y,
        homeX: e.x,
        homeY: e.y,
        facing: e.facing || 4,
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
        sprite: def.sprite,
        alive: true,
        animTime: 0,
      };
    });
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

  private vecToDir(dx: number, dy: number, count: number): number {
    const dirs = Math.max(1, count || 8);
    const angle = Math.atan2(dy, dx);
    const norm = (angle + Math.PI * 2 + Math.PI / dirs) % (Math.PI * 2);
    return Math.floor((norm / (Math.PI * 2)) * dirs) % dirs;
  }

  private damageEntity(ent: LiveEntity, dmg: number): void {
    ent.hp -= dmg;
    this.floatTexts.push({ x: ent.x, y: ent.y - 0.6, text: `-${dmg}`, color: "#f2c14e", life: 0.9 });
    if (ent.hp <= 0) {
      ent.alive = false;
      ent.respawnTimer = ent.respawnSeconds;
      this.grantExp(ent.expReward);
      this.floatTexts.push({ x: ent.x, y: ent.y - 1.0, text: `+${ent.expReward} EXP`, color: "#67d8c5", life: 0.9 });
      this.advanceKillQuests(ent.actorId);
      this.emitHud();
    }
  }

  private switchMap(mapId: string, tx: number, ty: number): void {
    const next = this.mapById.get(mapId);
    if (!next) return;
    this.currentMap = next;
    this.player.x = tx;
    this.player.y = ty;
    this.entities = this.spawnEntities(next);
    this.projectiles = [];
    this.slashes = [];
    this.activeDialogue = null;
    this.portalLock = 0.65;
    this.floatTexts.push({ x: tx, y: ty - 0.6, text: next.name, color: "#67d8c5", life: 1.0 });
    this.emitHud();
  }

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
      viewMode: this.viewMode,
      dialogueSpeaker,
      dialogueText,
      dialogueChoices,
      quests: this.quests
        .map((q) => {
          const def = this.questById.get(q.questId);
          return def
            ? {
                questId: q.questId,
                title: def.title,
                progress: q.progress,
                targetCount: def.target_count,
                completed: q.completed,
              }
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

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.time += dt;
    const p = this.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.healCd = Math.max(0, p.healCd - dt);
    p.aoeCd = Math.max(0, p.aoeCd - dt);
    p.mp = Math.min(p.maxMp, p.mp + dt * 4.5);
    this.portalLock = Math.max(0, this.portalLock - dt);

    let ix = 0;
    let iy = 0;
    if (!this.activeDialogue) {
      if (this.keys.has("w") || this.keys.has("arrowup")) iy -= 1;
      if (this.keys.has("s") || this.keys.has("arrowdown")) iy += 1;
      if (this.keys.has("a") || this.keys.has("arrowleft")) ix -= 1;
      if (this.keys.has("d") || this.keys.has("arrowright")) ix += 1;
    }

    if (ix !== 0 || iy !== 0) {
      let mx = ix;
      let my = iy;
      if (this.viewMode === "isometric25_d") {
        mx = ix + iy;
        my = iy - ix;
      }
      const len = Math.hypot(mx, my) || 1;
      mx /= len;
      my /= len;
      p.dx = mx;
      p.dy = my;
      p.facing = this.vecToDir(mx, my, this.playerDef.sprite.directions);
      p.moving = true;
      p.animTime += dt;

      const step = (this.playerDef.stats.move_speed || 4.2) * dt;
      const nx = p.x + mx * step;
      const ny = p.y + my * step;
      if (!this.isSolid(nx, p.y)) p.x = nx;
      if (!this.isSolid(p.x, ny)) p.y = ny;
    } else {
      p.moving = false;
    }

    if (this.portalLock <= 0) {
      for (const portal of this.currentMap.portals) {
        if (Math.hypot(p.x - (portal.x + 0.5), p.y - (portal.y + 0.5)) < 0.72) {
          this.switchMap(portal.target_map_id, portal.target_x, portal.target_y);
          return;
        }
      }
    }

    for (const ent of this.entities) {
      if (!ent.alive) {
        ent.respawnTimer -= dt;
        if (ent.respawnTimer <= 0) {
          ent.alive = true;
          ent.hp = ent.maxHp;
          ent.x = ent.homeX;
          ent.y = ent.homeY;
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
          ent.facing = this.vecToDir(vx, vy, ent.sprite.directions);
          ent.animTime += dt;
        } else if (dist <= ent.range && ent.attackCd <= 0) {
          ent.attackCd = 1.1;
          const dmg = Math.max(2, ent.attack - Math.floor((this.playerDef.stats.defense + p.bonusDef) * 0.5));
          p.hp -= dmg;
          this.floatTexts.push({ x: p.x, y: p.y - 0.6, text: `-${dmg}`, color: "#ff6b6b", life: 0.9 });
          this.emitHud();
          if (p.hp <= 0) {
            this.reset();
            return;
          }
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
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
      if (hit || pr.life <= 0) this.projectiles.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      this.floatTexts[i].life -= dt;
      this.floatTexts[i].y -= dt * 0.9;
      if (this.floatTexts[i].life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private worldToScreen(wx: number, wy: number, camX: number, camY: number) {
    if (this.viewMode === "isometric25_d") {
      const tw = this.project.iso_tile_width || 68;
      const th = this.project.iso_tile_height || 34;
      const dx = wx - camX;
      const dy = wy - camY;
      return {
        sx: this.canvas.width * 0.5 + (dx - dy) * (tw * 0.5),
        sy: this.canvas.height * 0.5 + (dx + dy) * (th * 0.5),
      };
    }
    const ts = this.project.tile_size || 48;
    return {
      sx: this.canvas.width * 0.5 + (wx - camX) * ts,
      sy: this.canvas.height * 0.5 + (wy - camY) * ts,
    };
  }

  private drawTileSurface(def: TileDef, sx: number, sy: number, tw: number, th: number, ts: number, elevPx: number, x: number, y: number) {
    const ctx = this.ctx;
    const img = def.asset_id ? this.images.get(def.asset_id) : undefined;
    const srcSize = def.tile_src_size || 32;
    const hasImg = Boolean(img && img.complete && img.naturalWidth > 0);
    if (!hasImg && !def.asset_id) {
      const iso = this.viewMode === "isometric25_d";
      drawTerrain(ctx, def, sx, sy, iso ? tw : ts, iso ? th : ts, iso, x, y, elevPx);
      return;
    }

    if (this.viewMode === "isometric25_d") {
      const hw = tw * 0.5;
      const hh = th * 0.5;
      if (elevPx > 0) {
        ctx.fillStyle = "rgba(0,0,0,0.32)";
        ctx.beginPath();
        ctx.moveTo(sx, sy - hh - elevPx);
        ctx.lineTo(sx + hw, sy - elevPx);
        ctx.lineTo(sx + hw, sy);
        ctx.lineTo(sx, sy + hh);
        ctx.lineTo(sx - hw, sy);
        ctx.lineTo(sx - hw, sy - elevPx);
        ctx.closePath();
        ctx.fill();
      }
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx, sy - hh - elevPx);
      ctx.lineTo(sx + hw, sy - elevPx);
      ctx.lineTo(sx, sy + hh - elevPx);
      ctx.lineTo(sx - hw, sy - elevPx);
      ctx.closePath();
      if (hasImg && img) {
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          def.tile_col * srcSize,
          def.tile_row * srcSize,
          srcSize,
          srcSize,
          sx - hw,
          sy - hh - elevPx,
          tw,
          th
        );
      } else {
        ctx.fillStyle = def.color;
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    } else {
      if (hasImg && img) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          def.tile_col * srcSize,
          def.tile_row * srcSize,
          srcSize,
          srcSize,
          sx - ts * 0.5,
          sy - ts * 0.5,
          ts,
          ts
        );
      } else {
        ctx.fillStyle = def.color;
        ctx.fillRect(sx - ts * 0.5, sy - ts * 0.5, ts, ts);
        ctx.strokeStyle = "rgba(255,255,255,0.04)";
        ctx.strokeRect(sx - ts * 0.5, sy - ts * 0.5, ts, ts);
      }
    }
  }

  private drawActor(
    x: number,
    y: number,
    name: string,
    color: string,
    accent: string,
    hp: number,
    maxHp: number,
    isBoss: boolean,
    spriteCfg: DirectionalSpriteConfig,
    facing: number,
    animTime: number,
    camX: number,
    camY: number
  ) {
    const ctx = this.ctx;
    const pos = this.worldToScreen(x, y, camX, camY);
    const radius = isBoss ? 22 : 16;

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy + 4, radius * 0.85, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = spriteCfg.asset_id ? this.images.get(spriteCfg.asset_id) : undefined;
    if (img && img.complete && img.naturalWidth > 0) {
      const cols = Math.max(1, spriteCfg.columns || 4);
      const rows = Math.max(1, spriteCfg.rows || 8);
      const fw = img.naturalWidth / cols;
      const fh = img.naturalHeight / rows;
      const row = Math.min(rows - 1, facing % rows);
      const col = Math.floor(animTime * (spriteCfg.fps || 8)) % cols;
      const dw = fw * (spriteCfg.scale || 1);
      const dh = fh * (spriteCfg.scale || 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, col * fw, row * fh, fw, fh, pos.sx - dw * 0.5, pos.sy - dh * (spriteCfg.pivot_y || 0.9), dw, dh);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy - radius * 0.9, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = isBoss ? 2.5 : 1.5;
      ctx.stroke();
    }

    ctx.font = "600 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#eaf4ef";
    ctx.fillText(name, pos.sx, pos.sy - radius * 2.15);

    if (maxHp > 0) {
      const bw = isBoss ? 56 : 38;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(pos.sx - bw / 2, pos.sy - radius * 2.0, bw, 5);
      ctx.fillStyle = isBoss ? "#f2c14e" : "#5bd6c5";
      ctx.fillRect(pos.sx - bw / 2, pos.sy - radius * 2.0, bw * Math.max(0, hp / maxHp), 5);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = this.currentMap.ambient_color || "#131c1a";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const p = this.player;
    const camX = p.x;
    const camY = p.y;
    const ts = this.project.tile_size || 48;
    const tw = this.project.iso_tile_width || 68;
    const th = this.project.iso_tile_height || 34;

    const groundLayer = this.currentMap.layers.find((l) => l.kind === "ground" && l.visible);
    if (groundLayer) {
      for (let y = 0; y < this.currentMap.height; y++) {
        for (let x = 0; x < this.currentMap.width; x++) {
          const def = this.tileById.get(groundLayer.cells[y * this.currentMap.width + x]);
          if (!def) continue;
          const pos = this.worldToScreen(x + 0.5, y + 0.5, camX, camY);
          this.drawTileSurface(def, pos.sx, pos.sy, tw, th, ts, Math.max(0, def.elevation * 16), x, y);
        }
      }
    }

    for (const portal of this.currentMap.portals) {
      const pos = this.worldToScreen(portal.x + 0.5, portal.y + 0.5, camX, camY);
      const pulse = 1 + Math.sin(this.time * 4) * 0.14;
      ctx.strokeStyle = "#67d8c5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.sx, pos.sy, 16 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const drawables: Array<{ depth: number; draw: () => void }> = [];
    const decorLayer = this.currentMap.layers.find((l) => l.kind === "decor" && l.visible);
    if (decorLayer) {
      for (let y = 0; y < this.currentMap.height; y++) {
        for (let x = 0; x < this.currentMap.width; x++) {
          const def = this.tileById.get(decorLayer.cells[y * this.currentMap.width + x]);
          if (!def) continue;
          drawables.push({
            depth: this.viewMode === "isometric25_d" ? x + y : y + 0.5,
            draw: () => {
              const pos = this.worldToScreen(x + 0.5, y + 0.5, camX, camY);
              this.drawTileSurface(def, pos.sx, pos.sy, tw * 0.88, th * 0.88, ts * 0.86, Math.max(12, def.elevation * 22), x, y);
            },
          });
        }
      }
    }

    drawables.push({
      depth: this.viewMode === "isometric25_d" ? p.x + p.y : p.y,
      draw: () =>
        this.drawActor(
          p.x,
          p.y,
          this.playerDef.name,
          this.playerDef.color,
          this.playerDef.accent_color,
          p.hp,
          p.maxHp,
          false,
          this.playerDef.sprite,
          p.facing,
          p.animTime,
          camX,
          camY
        ),
    });

    for (const ent of this.entities) {
      if (!ent.alive) continue;
      drawables.push({
        depth: this.viewMode === "isometric25_d" ? ent.x + ent.y : ent.y,
        draw: () =>
          this.drawActor(
            ent.x,
            ent.y,
            ent.name,
            ent.color,
            ent.accent,
            ent.hp,
            ent.maxHp,
            ent.role === "boss",
            ent.sprite,
            ent.facing,
            ent.animTime,
            camX,
            camY
          ),
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    for (const sl of this.slashes) {
      const pos = this.worldToScreen(sl.x, sl.y, camX, camY);
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy - 12, sl.r * 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const pr of this.projectiles) {
      const pos = this.worldToScreen(pr.x, pr.y, camX, camY);
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy - 14, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ft of this.floatTexts) {
      const pos = this.worldToScreen(ft.x, ft.y, camX, camY);
      ctx.font = "700 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pos.sx, pos.sy - 26);
    }
  }
}
