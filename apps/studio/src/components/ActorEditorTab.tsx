import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { studioApi } from "../api/bridge";
import { createActorMesh3D } from "../runtime/scene3d";
import type { ActorDef, ActorRole, GameProject } from "../types/game";

interface ActorEditorTabProps {
  project: GameProject;
  onChange: (project: GameProject) => void;
}

const ROLE_LABELS: Record<ActorRole, string> = {
  player: "Người chơi",
  npc: "NPC",
  monster: "Quái vật",
  boss: "Boss",
};

export function ActorEditorTab({ project, onChange }: ActorEditorTabProps) {
  const [selectedId, setSelectedId] = useState(project.actors[0]?.id || "");
  const [previewDir, setPreviewDir] = useState(0);
  const [previewMode, setPreviewMode] = useState<"2d" | "3d">("2d");
  const [spriteUrl, setSpriteUrl] = useState<string | null>(null);
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage3dRef = useRef<HTMLDivElement | null>(null);

  const actor = project.actors.find((a) => a.id === selectedId) || project.actors[0];
  const spriteAssets = project.assets.filter(
    (a) => a.kind === "sprite_sheet" || a.kind === "image"
  );
  const modelAssets = project.assets.filter((a) => a.kind === "model3_d");

  const updateActor = (updater: (cur: ActorDef) => ActorDef) => {
    if (!actor) return;
    onChange({
      ...project,
      actors: project.actors.map((a) => (a.id === actor.id ? updater(a) : a)),
    });
  };

  const handleAddActor = (role: ActorRole) => {
    const newActor: ActorDef = {
      id: `actor_${Date.now()}`,
      name: role === "boss" ? "Boss Mới" : role === "npc" ? "NPC Mới" : "Quái Mới",
      role,
      color: role === "boss" ? "#c93b2b" : role === "npc" ? "#c79a4b" : "#9c524b",
      accent_color: "#f2e7d5",
      stats: {
        max_hp: role === "boss" ? 300 : 90,
        max_mp: 40,
        attack: role === "boss" ? 28 : 15,
        defense: 6,
        move_speed: role === "npc" ? 0 : 2.8,
        attack_range: 1.5,
        attack_cooldown: 0.9,
        exp_reward: role === "boss" ? 200 : 40,
      },
      sprite: {
        asset_id: null,
        directions: 8,
        columns: 4,
        rows: 8,
        fps: 8,
        idle_frames: [0, 0],
        walk_frames: [0, 3],
        attack_frames: [0, 3],
        pivot_y: 0.9,
        scale: role === "boss" ? 1.3 : 1,
      },
      model_3d_asset_id: null,
      skill_ids: [],
      default_dialogue: role === "npc" ? ["Xin chào đạo hữu!"] : [],
    };
    onChange({ ...project, actors: [...project.actors, newActor] });
    setSelectedId(newActor.id);
  };

  useEffect(() => {
    const assetRef = project.assets.find((a) => a.id === actor?.sprite.asset_id);
    if (!assetRef) {
      setSpriteUrl(null);
    } else {
      let cancelled = false;
      studioApi.readProjectAssetDataUrl(assetRef.relative_path).then((url) => {
        if (!cancelled) setSpriteUrl(url);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [actor?.sprite.asset_id, project.assets]);

  useEffect(() => {
    const modelRef = project.assets.find((a) => a.id === actor?.model_3d_asset_id);
    if (!modelRef) {
      setGlbUrl(null);
      return;
    }
    let cancelled = false;
    studioApi.readProjectAssetDataUrl(modelRef.relative_path).then((url) => {
      if (!cancelled) setGlbUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [actor?.model_3d_asset_id, project.assets]);

  // Live 3D turntable preview (Three.js + GLB)
  useEffect(() => {
    if (previewMode !== "3d" || !stage3dRef.current || !actor) return;
    const el = stage3dRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(260, 210);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 260 / 210, 0.1, 40);
    camera.position.set(0, 1.55, 3.1);
    camera.lookAt(0, 0.65, 0);

    scene.add(new THREE.HemisphereLight(0xd9f5ee, 0x1a2624, 1.1));
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.4);
    sun.position.set(3, 5, 4);
    scene.add(sun);

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.82, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d2d2a, roughness: 0.7 })
    );
    ped.position.y = -0.04;
    scene.add(ped);

    const mixers: THREE.AnimationMixer[] = [];
    const glbMap = new Map<string, string>();
    if (actor.model_3d_asset_id && glbUrl) glbMap.set(actor.model_3d_asset_id, glbUrl);
    const mesh = createActorMesh3D(actor, 1.0, glbMap, mixers);
    scene.add(mesh);

    const clock = new THREE.Clock();
    let raf = 0;
    const renderLoop = () => {
      const dt = Math.min(0.05, clock.getDelta());
      mesh.rotation.y += dt * 0.9;
      for (const m of mixers) m.update(dt);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderLoop);
    };
    renderLoop();
    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [previewMode, actor, glbUrl]);

  // Live animated preview of directional sprite sheet or stylized token
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !actor) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let img: HTMLImageElement | null = null;
    if (spriteUrl) {
      img = new Image();
      img.src = spriteUrl;
    }

    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const elapsed = (now - start) / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.62;

      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 26, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      if (img && img.complete && img.naturalWidth > 0) {
        const cols = Math.max(1, actor.sprite.columns || 4);
        const rows = Math.max(1, actor.sprite.rows || 8);
        const fw = img.naturalWidth / cols;
        const fh = img.naturalHeight / rows;
        const row = previewDir % rows;
        const col = Math.floor(elapsed * (actor.sprite.fps || 8)) % cols;
        const scale = Math.min(2.2, 130 / Math.max(fw, fh)) * (actor.sprite.scale || 1);
        const dw = fw * scale;
        const dh = fh * scale;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, col * fw, row * fh, fw, fh, cx - dw * 0.5, cy - dh * actor.sprite.pivot_y, dw, dh);
      } else {
        const dirs = Math.max(1, actor.sprite.directions || 8);
        const angle = (previewDir / dirs) * Math.PI * 2;
        const bob = Math.sin(elapsed * 6) * 4;
        ctx.fillStyle = actor.color;
        ctx.beginPath();
        ctx.arc(cx, cy - 18 + bob, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = actor.accent_color;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.strokeStyle = "#f2c76e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 18 + bob);
        ctx.lineTo(cx + Math.cos(angle) * 42, cy - 18 + bob + Math.sin(angle) * 28);
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [actor, spriteUrl, previewDir]);

  if (!actor) return null;

  return (
    <div className="workspace-two">
      {/* Left: Actor & Skill List */}
      <aside className="panel">
        <div className="panel-header">
          <span className="panel-title">Nhân vật &amp; Kỹ năng</span>
          <div style={{ display: "flex", gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={() => handleAddActor("monster")}>
              + Quái
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handleAddActor("npc")}>
              + NPC
            </button>
          </div>
        </div>
        <div className="panel-scroll">
          <div className="section-block">
            <span className="section-label">Thực thể RPG ({project.actors.length})</span>
            {project.actors.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`list-item ${a.id === actor.id ? "selected" : ""}`}
                onClick={() => setSelectedId(a.id)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="swatch" style={{ background: a.color }} />
                  <span style={{ fontWeight: 600 }}>{a.name}</span>
                </div>
                <span className={`badge ${a.role === "boss" ? "badge-gold" : "badge-jade"}`}>
                  {ROLE_LABELS[a.role]}
                </span>
              </button>
            ))}
          </div>

          <div className="section-block">
            <span className="section-label">Kỹ năng hiện có ({project.skills.length})</span>
            {project.skills.map((s) => (
              <div key={s.id} className="list-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                  <strong style={{ fontSize: 12.5 }}>{s.name}</strong>
                  <span className="badge">{s.mp_cost} MP</span>
                </div>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.description}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right: Actor Detail Editor */}
      <section className="stage" style={{ overflowY: "auto", padding: 18, gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 18, alignItems: "start" }}>
          {/* Directional preview card */}
          <div
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 12,
              padding: 14,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="panel-title">Xem trước nhân vật</span>
              <div className="segmented">
                <button
                  type="button"
                  className={previewMode === "2d" ? "active" : ""}
                  onClick={() => setPreviewMode("2d")}
                >
                  2D ({actor.sprite.directions}h)
                </button>
                <button
                  id="actor-preview-3d"
                  type="button"
                  className={previewMode === "3d" ? "active" : ""}
                  onClick={() => setPreviewMode("3d")}
                >
                  3D GLB
                </button>
              </div>
            </div>
            <div className="preview-box" style={{ minHeight: 220 }}>
              {previewMode === "3d" ? (
                <div ref={stage3dRef} style={{ width: 260, height: 210 }} />
              ) : (
                <canvas ref={canvasRef} width={260} height={200} />
              )}
            </div>
            <div className="field">
              <label>Xoay hướng xem trước (hướng #{previewDir + 1})</label>
              <input
                type="range"
                min={0}
                max={Math.max(0, actor.sprite.directions - 1)}
                value={previewDir % Math.max(1, actor.sprite.directions)}
                onChange={(e) => setPreviewDir(Number(e.target.value))}
              />
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              Gắn sprite sheet dựng từ mô hình 3D (tab Kho tài nguyên) để hiển thị nhân vật 4/8/16/32 hướng ngay khi chạy thử.
            </div>
          </div>

          {/* Properties form */}
          <div
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 12,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div className="field-row">
              <div className="field">
                <label>Tên nhân vật / quái</label>
                <input
                  className="input"
                  value={actor.name}
                  onChange={(e) => updateActor((a) => ({ ...a, name: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Vai trò</label>
                <select
                  className="select"
                  value={actor.role}
                  onChange={(e) => updateActor((a) => ({ ...a, role: e.target.value as ActorRole }))}
                >
                  <option value="player">Người chơi</option>
                  <option value="npc">NPC</option>
                  <option value="monster">Quái vật</option>
                  <option value="boss">Boss</option>
                </select>
              </div>
            </div>

            <span className="section-label">Chỉ số chiến đấu RPG</span>
            <div className="field-row">
              <div className="field">
                <label>Sinh lực (HP)</label>
                <input
                  className="input"
                  type="number"
                  value={actor.stats.max_hp}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, max_hp: Number(e.target.value) } }))
                  }
                />
              </div>
              <div className="field">
                <label>Nội lực (MP)</label>
                <input
                  className="input"
                  type="number"
                  value={actor.stats.max_mp}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, max_mp: Number(e.target.value) } }))
                  }
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tấn công (ATK)</label>
                <input
                  className="input"
                  type="number"
                  value={actor.stats.attack}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, attack: Number(e.target.value) } }))
                  }
                />
              </div>
              <div className="field">
                <label>Phòng thủ (DEF)</label>
                <input
                  className="input"
                  type="number"
                  value={actor.stats.defense}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, defense: Number(e.target.value) } }))
                  }
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tốc độ di chuyển</label>
                <input
                  className="input"
                  type="number"
                  step={0.2}
                  value={actor.stats.move_speed}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, move_speed: Number(e.target.value) } }))
                  }
                />
              </div>
              <div className="field">
                <label>EXP khi hạ gục</label>
                <input
                  className="input"
                  type="number"
                  value={actor.stats.exp_reward}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, stats: { ...a.stats, exp_reward: Number(e.target.value) } }))
                  }
                />
              </div>
            </div>

            <span className="section-label">Sprite 2D / 2.5D &amp; Mô hình 3D (từ Kho tài nguyên)</span>
            <div className="field-row">
              <div className="field">
                <label>Sprite Sheet 2D/2.5D</label>
                <select
                  className="select"
                  value={actor.sprite.asset_id || ""}
                  onChange={(e) =>
                    updateActor((a) => ({
                      ...a,
                      sprite: { ...a.sprite, asset_id: e.target.value || null },
                    }))
                  }
                >
                  <option value="">(Mặc định hình khối RPG)</option>
                  {spriteAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Mô hình 3D GLB (cho Giai đoạn 3)</label>
                <select
                  className="select"
                  value={actor.model_3d_asset_id || ""}
                  onChange={(e) =>
                    updateActor((a) => ({ ...a, model_3d_asset_id: e.target.value || null }))
                  }
                >
                  <option value="">(Chưa gắn)</option>
                  {modelAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Số hướng</label>
                <select
                  className="select"
                  value={actor.sprite.directions}
                  onChange={(e) => {
                    const dirs = Number(e.target.value);
                    updateActor((a) => ({
                      ...a,
                      sprite: { ...a.sprite, directions: dirs, rows: dirs },
                    }));
                  }}
                >
                  <option value={4}>4 hướng</option>
                  <option value={8}>8 hướng</option>
                  <option value={16}>16 hướng</option>
                  <option value={32}>32 hướng</option>
                </select>
              </div>
              <div className="field">
                <label>Số cột khung hình</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={32}
                  value={actor.sprite.columns}
                  onChange={(e) =>
                    updateActor((a) => ({
                      ...a,
                      sprite: { ...a.sprite, columns: Number(e.target.value) },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
