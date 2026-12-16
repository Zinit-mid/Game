(function () {
  const project = window.__GAME_PROJECT__;
  if (!project) return;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const mapLabel = document.getElementById("map-label");
  const btnMode = document.getElementById("btn-mode");
  const btnReset = document.getElementById("btn-reset");

  const tileById = new Map((project.tile_palette || []).map((t) => [t.id, t]));
  const actorById = new Map((project.actors || []).map((a) => [a.id, a]));
  const mapById = new Map((project.maps || []).map((m) => [m.id, m]));
  const itemById = new Map((project.items || []).map((i) => [i.id, i]));
  const questById = new Map((project.quests || []).map((q) => [q.id, q]));
  const dialogueById = new Map((project.dialogues || []).map((d) => [d.id, d]));
  const loadedImages = new Map();

  for (const asset of project.assets || []) {
    if (asset.kind === "sprite_sheet" || asset.kind === "image" || asset.kind === "tileset") {
      const img = new Image();
      img.src = asset.relative_path;
      loadedImages.set(asset.id, img);
    }
  }

  let audioCtx = null;
  function playTone(freq, duration, type, volume) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume || 0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (duration || 0.14));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (duration || 0.14));
    } catch (_) {}
  }

  let viewMode = project.view_mode === "isometric25_d" ? "isometric25_d" : "top_down2_d";
  let currentMap = mapById.get(project.start_map_id) || project.maps[0];
  const playerDef = actorById.get(project.player_actor_id) || project.actors[0];
  const keys = new Set();
  let state = createInitialState();

  function createInitialState() {
    const startMap = mapById.get(project.start_map_id) || project.maps[0];
    currentMap = startMap;
    return {
      player: {
        x: startMap.spawn_x,
        y: startMap.spawn_y,
        dx: 0,
        dy: 1,
        facing: 4,
        hp: playerDef.stats.max_hp,
        maxHp: playerDef.stats.max_hp,
        mp: playerDef.stats.max_mp,
        maxMp: playerDef.stats.max_mp,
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
      },
      inventory: [
        ...(itemById.has("item_hp_pill") ? [{ itemId: "item_hp_pill", qty: 2 }] : []),
        ...(itemById.has("item_mp_pill") ? [{ itemId: "item_mp_pill", qty: 1 }] : []),
      ],
      quests: [],
      entities: spawnEntities(startMap),
      projectiles: [],
      slashes: [],
      floatTexts: [],
      dialogue: null,
      portalLock: 0.4,
      time: 0,
    };
  }

  function spawnEntities(map) {
    return (map.entities || []).map((e) => {
      const def = actorById.get(e.actor_id) || playerDef;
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
        dialogue: e.dialogue && e.dialogue.length ? e.dialogue : def.default_dialogue || [],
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

  function addItem(itemId) {
    const def = itemById.get(itemId);
    if (!def) return;
    const slot = state.inventory.find((s) => s.itemId === itemId);
    if (slot) slot.qty += 1;
    else state.inventory.push({ itemId, qty: 1 });
    addFloatText(state.player.x, state.player.y - 0.8, "+1 " + def.name, "#f2c14e");
  }

  function useItemSlot(slotIndex) {
    const slot = state.inventory[slotIndex];
    if (!slot || slot.qty <= 0) return;
    const def = itemById.get(slot.itemId);
    if (!def) return;
    const p = state.player;
    if (def.kind === "weapon" || def.kind === "armor") {
      p.bonusAtk += def.attack_bonus || 0;
      p.bonusDef += def.defense_bonus || 0;
      slot.qty -= 1;
      addFloatText(p.x, p.y - 0.8, "Trang bị " + def.name + "!", "#5bd6c5");
      playTone(520, 0.18, "sine", 0.08);
    } else {
      if (def.hp_restore > 0) p.hp = Math.min(p.maxHp, p.hp + def.hp_restore);
      if (def.mp_restore > 0) p.mp = Math.min(p.maxMp, p.mp + def.mp_restore);
      slot.qty -= 1;
      addFloatText(p.x, p.y - 0.8, "Dùng " + def.name, "#69db7c");
      playTone(440, 0.15, "sine", 0.07);
    }
    state.inventory = state.inventory.filter((s) => s.qty > 0);
  }

  function acceptQuest(questId) {
    const def = questById.get(questId);
    if (!def) return;
    if (state.quests.some((q) => q.questId === questId)) return;
    state.quests.push({ questId, progress: 0, completed: false });
    addFloatText(state.player.x, state.player.y - 1.0, "Nhận NV: " + def.title, "#67d8c5");
    playTone(600, 0.2, "triangle", 0.07);
  }

  function advanceKillQuests(actorId) {
    for (const q of state.quests) {
      if (q.completed) continue;
      const def = questById.get(q.questId);
      if (!def || def.objective_kind !== "kill_actor" || def.target_id !== actorId) continue;
      q.progress += 1;
      if (q.progress >= def.target_count) {
        q.completed = true;
        grantExp(def.reward_exp);
        if (def.reward_item_id) addItem(def.reward_item_id);
        addFloatText(state.player.x, state.player.y - 1.2, "Hoàn thành: " + def.title + "!", "#69db7c");
        playTone(740, 0.28, "triangle", 0.09);
      }
    }
  }

  function grantExp(amount) {
    state.player.exp += amount;
    while (state.player.exp >= state.player.level * 100) {
      state.player.exp -= state.player.level * 100;
      state.player.level += 1;
      state.player.maxHp += 25;
      state.player.hp = state.player.maxHp;
      addFloatText(state.player.x, state.player.y - 1.1, "LÊN CẤP " + state.player.level + "!", "#69db7c");
    }
  }

  function isSolid(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= currentMap.width || ty >= currentMap.height) return true;
    for (const layer of currentMap.layers) {
      if (!layer.visible) continue;
      const tid = layer.cells[ty * currentMap.width + tx] || 0;
      if (tid === 0) continue;
      const def = tileById.get(tid);
      if (def && def.solid) return true;
    }
    return false;
  }

  function vecToDir(dx, dy, count) {
    const dirs = count || 8;
    const angle = Math.atan2(dy, dx);
    const norm = (angle + Math.PI * 2 + Math.PI / dirs) % (Math.PI * 2);
    return Math.floor((norm / (Math.PI * 2)) * dirs) % dirs;
  }

  function addFloatText(x, y, text, color) {
    state.floatTexts.push({ x, y, text, color, life: 1.0 });
  }

  function switchMap(mapId, tx, ty) {
    const next = mapById.get(mapId);
    if (!next) return;
    currentMap = next;
    state.player.x = tx;
    state.player.y = ty;
    state.entities = spawnEntities(next);
    state.projectiles = [];
    state.slashes = [];
    state.dialogue = null;
    state.portalLock = 0.65;
    addFloatText(tx, ty - 0.6, next.name, "#67d8c5");
  }

  function totalAtk() {
    return (playerDef.stats.attack || 20) + state.player.bonusAtk;
  }

  function doSwordSlash() {
    const p = state.player;
    if (p.attackCd > 0) return;
    p.attackCd = playerDef.stats.attack_cooldown || 0.45;
    const range = playerDef.stats.attack_range || 1.8;
    const hitX = p.x + p.dx * 1.05;
    const hitY = p.y + p.dy * 1.05;
    state.slashes.push({ x: hitX, y: hitY, r: range * 0.6, color: "#e6c36a", life: 0.22 });
    playTone(280, 0.09, "sawtooth", 0.05);
    for (const ent of state.entities) {
      if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
      if (Math.hypot(ent.x - hitX, ent.y - hitY) <= range) {
        damageEntity(ent, Math.max(4, totalAtk() - Math.floor(ent.defense * 0.4)));
      }
    }
  }

  function doSpiritBlade() {
    const p = state.player;
    if (p.skillCd > 0 || p.mp < 12) return;
    p.mp -= 12;
    p.skillCd = 1.6;
    playTone(540, 0.14, "triangle", 0.06);
    state.projectiles.push({
      x: p.x + p.dx * 0.4,
      y: p.y + p.dy * 0.4,
      vx: p.dx * 9.5,
      vy: p.dy * 9.5,
      dmg: Math.round(totalAtk() * 1.8),
      life: 0.72,
      color: "#5bd6c5",
    });
  }

  function doAreaNova() {
    const p = state.player;
    if (p.aoeCd > 0 || p.mp < 24) return;
    p.mp -= 24;
    p.aoeCd = 3.8;
    state.slashes.push({ x: p.x, y: p.y, r: 2.8, color: "#f2c14e", life: 0.35 });
    playTone(190, 0.24, "sawtooth", 0.07);
    for (const ent of state.entities) {
      if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
      if (Math.hypot(ent.x - p.x, ent.y - p.y) <= 3.1) {
        damageEntity(ent, Math.round(totalAtk() * 2.3));
      }
    }
  }

  function doHeal() {
    const p = state.player;
    if (p.healCd > 0 || p.mp < 18) return;
    p.mp -= 18;
    p.healCd = 4.2;
    const gain = Math.round(p.maxHp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + gain);
    addFloatText(p.x, p.y - 0.5, "+" + gain + " HP", "#69db7c");
    playTone(480, 0.2, "sine", 0.07);
  }

  function chooseDialogueOption(choiceIdx) {
    if (!state.dialogue || !state.dialogue.tree) return;
    const node = state.dialogue.tree.nodes.find((n) => n.id === state.dialogue.nodeId);
    if (!node) {
      state.dialogue = null;
      return;
    }
    const ch = node.choices[choiceIdx];
    if (!ch) return;
    if (ch.grant_quest_id) acceptQuest(ch.grant_quest_id);
    if (ch.give_item_id) addItem(ch.give_item_id);
    if (ch.next_node_id) {
      state.dialogue.nodeId = ch.next_node_id;
    } else {
      state.dialogue = null;
    }
  }

  function interactNpc() {
    if (state.dialogue) {
      if (state.dialogue.tree) {
        chooseDialogueOption(0);
      } else {
        state.dialogue.index += 1;
        if (state.dialogue.index >= state.dialogue.lines.length) state.dialogue = null;
      }
      return;
    }
    const p = state.player;
    for (const ent of state.entities) {
      if (!ent.alive || ent.role !== "npc") continue;
      if (Math.hypot(ent.x - p.x, ent.y - p.y) <= 2.4) {
        const tree = ent.dialogueTreeId ? dialogueById.get(ent.dialogueTreeId) : null;
        if (tree) {
          state.dialogue = { tree, nodeId: tree.start_node_id };
          return;
        }
        if (ent.dialogue.length) {
          state.dialogue = { speaker: ent.name, lines: ent.dialogue, index: 0 };
          return;
        }
      }
    }
  }

  function damageEntity(ent, dmg) {
    ent.hp -= dmg;
    addFloatText(ent.x, ent.y - 0.6, "-" + dmg, "#f2c14e");
    if (ent.hp <= 0) {
      ent.alive = false;
      ent.respawnTimer = ent.respawnSeconds;
      grantExp(ent.expReward);
      addFloatText(ent.x, ent.y - 1.0, "+" + ent.expReward + " EXP", "#67d8c5");
      advanceKillQuests(ent.actorId);
    }
  }

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (state.dialogue && state.dialogue.tree && ["1", "2", "3", "4"].includes(k)) {
      chooseDialogueOption(Number(k) - 1);
      return;
    }
    if (!state.dialogue && ["1", "2", "3"].includes(k)) {
      useItemSlot(Number(k) - 1);
      return;
    }
    if (k === " " || k === "j") doSwordSlash();
    if (k === "k") doSpiritBlade();
    if (k === "l") doHeal();
    if (k === "u") doAreaNova();
    if (k === "e") interactNpc();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

  btnMode.addEventListener("click", () => {
    viewMode = viewMode === "isometric25_d" ? "top_down2_d" : "isometric25_d";
  });
  btnReset.addEventListener("click", () => {
    state = createInitialState();
  });

  function worldToScreen(wx, wy, camX, camY) {
    if (viewMode === "isometric25_d") {
      const tw = project.iso_tile_width || 68;
      const th = project.iso_tile_height || 34;
      const dx = wx - camX;
      const dy = wy - camY;
      return {
        sx: canvas.width * 0.5 + (dx - dy) * (tw * 0.5),
        sy: canvas.height * 0.5 + (dx + dy) * (th * 0.5),
      };
    }
    const ts = project.tile_size || 48;
    return {
      sx: canvas.width * 0.5 + (wx - camX) * ts,
      sy: canvas.height * 0.5 + (wy - camY) * ts,
    };
  }

  function update(dt) {
    state.time += dt;
    const p = state.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.healCd = Math.max(0, p.healCd - dt);
    p.aoeCd = Math.max(0, p.aoeCd - dt);
    p.mp = Math.min(p.maxMp, p.mp + dt * 4.5);
    state.portalLock = Math.max(0, state.portalLock - dt);

    let ix = 0;
    let iy = 0;
    if (!state.dialogue) {
      if (keys.has("w") || keys.has("arrowup")) iy -= 1;
      if (keys.has("s") || keys.has("arrowdown")) iy += 1;
      if (keys.has("a") || keys.has("arrowleft")) ix -= 1;
      if (keys.has("d") || keys.has("arrowright")) ix += 1;
    }

    if (ix !== 0 || iy !== 0) {
      let mx = ix;
      let my = iy;
      if (viewMode === "isometric25_d") {
        mx = ix + iy;
        my = iy - ix;
      }
      const len = Math.hypot(mx, my) || 1;
      mx /= len;
      my /= len;
      p.dx = mx;
      p.dy = my;
      p.facing = vecToDir(mx, my, playerDef.sprite.directions || 8);
      p.moving = true;
      p.animTime += dt;

      const step = (playerDef.stats.move_speed || 4.2) * dt;
      const nx = p.x + mx * step;
      const ny = p.y + my * step;
      if (!isSolid(nx, p.y)) p.x = nx;
      if (!isSolid(p.x, ny)) p.y = ny;
    } else {
      p.moving = false;
    }

    if (state.portalLock <= 0) {
      for (const portal of currentMap.portals || []) {
        if (Math.hypot(p.x - (portal.x + 0.5), p.y - (portal.y + 0.5)) < 0.72) {
          switchMap(portal.target_map_id, portal.target_x, portal.target_y);
          return;
        }
      }
    }

    for (const ent of state.entities) {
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
          if (!isSolid(nx, ent.y)) ent.x = nx;
          if (!isSolid(ent.x, ny)) ent.y = ny;
          ent.facing = vecToDir(vx, vy, ent.sprite.directions || 8);
          ent.animTime += dt;
        } else if (dist <= ent.range && ent.attackCd <= 0) {
          ent.attackCd = 1.1;
          const dmg = Math.max(2, ent.attack - Math.floor((playerDef.stats.defense + p.bonusDef) * 0.5));
          p.hp -= dmg;
          addFloatText(p.x, p.y - 0.6, "-" + dmg, "#ff6b6b");
          if (p.hp <= 0) {
            state = createInitialState();
            return;
          }
        }
      }
    }

    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      let hit = isSolid(pr.x, pr.y);
      if (!hit) {
        for (const ent of state.entities) {
          if (!ent.alive || (ent.role !== "monster" && ent.role !== "boss")) continue;
          if (Math.hypot(ent.x - pr.x, ent.y - pr.y) < 0.75) {
            damageEntity(ent, pr.dmg);
            hit = true;
            break;
          }
        }
      }
      if (hit || pr.life <= 0) state.projectiles.splice(i, 1);
    }

    for (let i = state.slashes.length - 1; i >= 0; i--) {
      state.slashes[i].life -= dt;
      if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
    }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      state.floatTexts[i].life -= dt;
      state.floatTexts[i].y -= dt * 0.9;
      if (state.floatTexts[i].life <= 0) state.floatTexts.splice(i, 1);
    }
  }

  function drawTileSurface(def, sx, sy, tw, th, ts, elevPx, x, y) {
    const img = def.asset_id ? loadedImages.get(def.asset_id) : null;
    const srcSize = def.tile_src_size || 32;
    const hasImg = img && img.complete && img.naturalWidth > 0;
    if (!hasImg && !def.asset_id) {
      const iso = viewMode === "isometric25_d";
      drawTerrain(ctx, def, sx, sy, iso ? tw : ts, iso ? th : ts, iso, x, y, elevPx);
      return;
    }

    if (viewMode === "isometric25_d") {
      const hw = tw * 0.5;
      const hh = th * 0.5;
      if (elevPx > 0) {
        ctx.fillStyle = "rgba(0,0,0,0.3)";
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
      if (hasImg) {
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
      if (hasImg) {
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

  function drawActor(x, y, name, color, accent, hp, maxHp, isBoss, spriteCfg, facing, animTime, camX, camY) {
    const pos = worldToScreen(x, y, camX, camY);
    const radius = isBoss ? 22 : 16;

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy + 4, radius * 0.85, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = spriteCfg && spriteCfg.asset_id ? loadedImages.get(spriteCfg.asset_id) : null;
    if (img && img.complete && img.naturalWidth > 0) {
      const cols = Math.max(1, spriteCfg.columns || 4);
      const rows = Math.max(1, spriteCfg.rows || 8);
      const fw = img.naturalWidth / cols;
      const fh = img.naturalHeight / rows;
      const row = Math.min(rows - 1, facing % rows);
      const col = Math.floor(animTime * (spriteCfg.fps || 8)) % cols;
      const scale = spriteCfg.scale || 1;
      const dw = fw * scale;
      const dh = fh * scale;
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

  function render() {
    ctx.fillStyle = currentMap.ambient_color || "#131c1a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const p = state.player;
    const camX = p.x;
    const camY = p.y;
    const ts = project.tile_size || 48;
    const tw = project.iso_tile_width || 68;
    const th = project.iso_tile_height || 34;

    mapLabel.textContent =
      "— " + currentMap.name + " (" + (viewMode === "isometric25_d" ? "2.5D Isometric" : "2D Top-Down") + ")";

    const groundLayer = currentMap.layers.find((l) => l.kind === "ground" && l.visible);
    if (groundLayer) {
      for (let y = 0; y < currentMap.height; y++) {
        for (let x = 0; x < currentMap.width; x++) {
          const def = tileById.get(groundLayer.cells[y * currentMap.width + x]);
          if (!def) continue;
          const pos = worldToScreen(x + 0.5, y + 0.5, camX, camY);
          drawTileSurface(def, pos.sx, pos.sy, tw, th, ts, Math.max(0, def.elevation * 16), x, y);
        }
      }
    }

    for (const portal of currentMap.portals || []) {
      const pos = worldToScreen(portal.x + 0.5, portal.y + 0.5, camX, camY);
      const pulse = 1 + Math.sin(state.time * 4) * 0.14;
      ctx.strokeStyle = "#67d8c5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pos.sx, pos.sy, 16 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const drawables = [];
    const decorLayer = currentMap.layers.find((l) => l.kind === "decor" && l.visible);
    if (decorLayer) {
      for (let y = 0; y < currentMap.height; y++) {
        for (let x = 0; x < currentMap.width; x++) {
          const def = tileById.get(decorLayer.cells[y * currentMap.width + x]);
          if (!def) continue;
          drawables.push({
            depth: viewMode === "isometric25_d" ? x + y : y + 0.5,
            draw() {
              const pos = worldToScreen(x + 0.5, y + 0.5, camX, camY);
              drawTileSurface(def, pos.sx, pos.sy, tw * 0.88, th * 0.88, ts * 0.86, Math.max(12, def.elevation * 22), x, y);
            },
          });
        }
      }
    }

    drawables.push({
      depth: viewMode === "isometric25_d" ? p.x + p.y : p.y,
      draw() {
        drawActor(p.x, p.y, playerDef.name, playerDef.color, playerDef.accent_color, p.hp, p.maxHp, false, playerDef.sprite, p.facing, p.animTime, camX, camY);
      },
    });
    for (const ent of state.entities) {
      if (!ent.alive) continue;
      drawables.push({
        depth: viewMode === "isometric25_d" ? ent.x + ent.y : ent.y,
        draw() {
          drawActor(ent.x, ent.y, ent.name, ent.color, ent.accent, ent.hp, ent.maxHp, ent.role === "boss", ent.sprite, ent.facing, ent.animTime, camX, camY);
        },
      });
    }
    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    for (const sl of state.slashes) {
      const pos = worldToScreen(sl.x, sl.y, camX, camY);
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy - 12, sl.r * 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const pr of state.projectiles) {
      const pos = worldToScreen(pr.x, pr.y, camX, camY);
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy - 14, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ft of state.floatTexts) {
      const pos = worldToScreen(ft.x, ft.y, camX, camY);
      ctx.font = "700 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pos.sx, pos.sy - 26);
    }

    // Player HUD
    ctx.fillStyle = "rgba(15, 24, 24, 0.88)";
    ctx.fillRect(14, 14, 248, 72);
    ctx.strokeStyle = "#2d4b46";
    ctx.strokeRect(14, 14, 248, 72);
    ctx.fillStyle = "#e8f3ee";
    ctx.textAlign = "left";
    ctx.font = "600 12px Segoe UI, sans-serif";
    ctx.fillText("Cấp " + p.level + " · ATK " + totalAtk() + " · " + playerDef.name, 24, 32);
    ctx.fillStyle = "#253634";
    ctx.fillRect(24, 40, 224, 10);
    ctx.fillStyle = "#d9534f";
    ctx.fillRect(24, 40, 224 * Math.max(0, p.hp / p.maxHp), 10);
    ctx.fillStyle = "#253634";
    ctx.fillRect(24, 55, 224, 10);
    ctx.fillStyle = "#3b9ab2";
    ctx.fillRect(24, 55, 224 * Math.max(0, p.mp / p.maxMp), 10);
    ctx.fillStyle = "#9fb2ac";
    ctx.font = "400 11px Segoe UI, sans-serif";
    ctx.fillText("Túi đồ (1–3): " + (state.inventory.map((s, idx) => "[" + (idx + 1) + "] " + (itemById.get(s.itemId)?.name || s.itemId) + "×" + s.qty).join("  ") || "Trống"), 24, 80);

    // Active quests HUD (top-right)
    if (state.quests.length > 0) {
      const h = 28 + state.quests.length * 20;
      ctx.fillStyle = "rgba(15, 24, 24, 0.88)";
      ctx.fillRect(canvas.width - 274, 14, 260, h);
      ctx.strokeStyle = "#c79a4b";
      ctx.strokeRect(canvas.width - 274, 14, 260, h);
      ctx.fillStyle = "#f2c14e";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.fillText("Nhiệm vụ đang làm", canvas.width - 262, 32);
      ctx.font = "400 11.5px Segoe UI, sans-serif";
      state.quests.forEach((q, idx) => {
        const def = questById.get(q.questId);
        if (!def) return;
        ctx.fillStyle = q.completed ? "#69db7c" : "#e8f3ee";
        ctx.fillText(
          (q.completed ? "✓ " : "• ") + def.title + " (" + Math.min(q.progress, def.target_count) + "/" + def.target_count + ")",
          canvas.width - 262,
          50 + idx * 19
        );
      });
    }

    // Dialogue box (supports branching DialogueTree + simple lines)
    if (state.dialogue) {
      ctx.fillStyle = "rgba(12, 20, 20, 0.94)";
      ctx.fillRect(68, canvas.height - 156, canvas.width - 136, 136);
      ctx.strokeStyle = "#c79a4b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(68, canvas.height - 156, canvas.width - 136, 136);

      if (state.dialogue.tree) {
        const node = state.dialogue.tree.nodes.find((n) => n.id === state.dialogue.nodeId);
        if (node) {
          ctx.fillStyle = "#f2c14e";
          ctx.font = "700 14px Segoe UI, sans-serif";
          ctx.fillText(node.speaker, 86, canvas.height - 130);
          ctx.fillStyle = "#e8f3ee";
          ctx.font = "400 13.5px Segoe UI, sans-serif";
          ctx.fillText(node.text, 86, canvas.height - 104);
          node.choices.forEach((ch, idx) => {
            ctx.fillStyle = "#67d8c5";
            ctx.font = "600 12.5px Segoe UI, sans-serif";
            ctx.fillText("[" + (idx + 1) + "] " + ch.label, 96, canvas.height - 74 + idx * 20);
          });
        }
      } else {
        ctx.fillStyle = "#f2c14e";
        ctx.font = "700 14px Segoe UI, sans-serif";
        ctx.fillText(state.dialogue.speaker, 86, canvas.height - 130);
        ctx.fillStyle = "#e8f3ee";
        ctx.font = "400 14px Segoe UI, sans-serif";
        ctx.fillText(state.dialogue.lines[state.dialogue.index] || "", 86, canvas.height - 96);
        ctx.fillStyle = "#8aa59f";
        ctx.font = "400 12px Segoe UI, sans-serif";
        ctx.fillText("[Nhấn E để tiếp tục]", canvas.width - 210, canvas.height - 34);
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
