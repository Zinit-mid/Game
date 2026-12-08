import { useEffect, useRef, useState } from "react";
import { studioApi } from "../api/bridge";
import { StudioGameRuntime } from "../runtime/engine2d";
import {
  PlaytestViewMode,
  Runtime3DHudState,
  Studio3DPlaytestRuntime,
} from "../runtime/scene3d";
import type { GameProject } from "../types/game";

interface PlaytestModalProps {
  project: GameProject;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function PlaytestModal({ project, onClose, onNotify }: PlaytestModalProps) {
  const [mode, setMode] = useState<PlaytestViewMode>(project.view_mode);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage3dRef = useRef<HTMLDivElement | null>(null);
  const runtime2dRef = useRef<StudioGameRuntime | null>(null);
  const runtime3dRef = useRef<Studio3DPlaytestRuntime | null>(null);
  const [hud, setHud] = useState<Runtime3DHudState | null>(null);

  useEffect(() => {
    let active = true;
    const loadAndStart = async () => {
      const images = new Map<string, HTMLImageElement>();
      const glbUrls = new Map<string, string>();

      for (const asset of project.assets) {
        const url = await studioApi.readProjectAssetDataUrl(asset.relative_path);
        if (!url || !active) continue;
        if (asset.kind === "sprite_sheet" || asset.kind === "image" || asset.kind === "tileset") {
          const img = new Image();
          img.src = url;
          images.set(asset.id, img);
        } else if (asset.kind === "model3_d") {
          glbUrls.set(asset.id, url);
        }
      }
      if (!active) return;

      if (mode === "scene3_d") {
        if (!stage3dRef.current) return;
        const rt3d = new Studio3DPlaytestRuntime(
          stage3dRef.current,
          project,
          images,
          glbUrls,
          (nextHud) => setHud(nextHud)
        );
        runtime3dRef.current = rt3d;
        rt3d.start();
      } else {
        if (!canvasRef.current) return;
        const projFor2d: GameProject = { ...project, view_mode: mode };
        const rt2d = new StudioGameRuntime(canvasRef.current, projFor2d, images, (nextHud) =>
          setHud(nextHud)
        );
        runtime2dRef.current = rt2d;
        rt2d.start();
      }
    };

    void loadAndStart();
    return () => {
      active = false;
      runtime2dRef.current?.destroy();
      runtime2dRef.current = null;
      runtime3dRef.current?.destroy();
      runtime3dRef.current = null;
    };
  }, [project, mode]);

  const activeRuntime = () => runtime3dRef.current || runtime2dRef.current;

  const handleLaunchBevy = async () => {
    const res = await studioApi.launchBevyNativePlaytest({ ...project, view_mode: mode });
    onNotify(res.message);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>Chạy thử — {project.name}</strong>
            {hud && <span className="badge badge-jade">{hud.mapName}</span>}
            {hud && (
              <span className="badge">
                Cấp {hud.level} · ATK {hud.atk} · HP {hud.hp}/{hud.maxHp} · MP {hud.mp}/{hud.maxMp}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div className="segmented" role="group" aria-label="Chế độ chạy thử">
              <button
                id="playtest-mode-2d"
                type="button"
                className={mode === "top_down2_d" ? "active" : ""}
                onClick={() => setMode("top_down2_d")}
              >
                2D
              </button>
              <button
                id="playtest-mode-25d"
                type="button"
                className={mode === "isometric25_d" ? "active" : ""}
                onClick={() => setMode("isometric25_d")}
              >
                2.5D
              </button>
              <button
                id="playtest-mode-3d"
                type="button"
                className={mode === "scene3_d" ? "active" : ""}
                onClick={() => setMode("scene3_d")}
              >
                3D Three.js
              </button>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => activeRuntime()?.toggleMute()}
            >
              {hud?.muted ? "Bật âm" : "Tắt âm"}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => activeRuntime()?.reset()}>
              Chơi lại
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={handleLaunchBevy}>
              Mở Bevy Native
            </button>
            <button id="btn-close-playtest" type="button" className="btn btn-sm" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ alignItems: "center", gap: 10 }}>
          <div style={{ position: "relative", width: "100%" }}>
            {mode === "scene3_d" ? (
              <div
                id="playtest-3d-stage"
                ref={stage3dRef}
                style={{
                  width: "100%",
                  height: "56vh",
                  minHeight: 380,
                  borderRadius: 10,
                  border: "1px solid var(--border-subtle)",
                  background: "#0d1514",
                  overflow: "hidden",
                }}
              />
            ) : (
              <canvas
                ref={canvasRef}
                width={1060}
                height={540}
                style={{
                  width: "100%",
                  maxHeight: "58vh",
                  objectFit: "contain",
                  aspectRatio: "1060 / 540",
                  borderRadius: 10,
                  border: "1px solid var(--border-subtle)",
                  background: "#0d1514",
                  display: "block",
                  margin: "0 auto",
                }}
              />
            )}

            {/* Active Quests overlay */}
            {hud && hud.quests.length > 0 && (
              <div
                style={{
                  position: "absolute",
                  top: 12,
                  right: 16,
                  background: "rgba(13, 21, 20, 0.9)",
                  border: "1px solid var(--accent-gold)",
                  borderRadius: 8,
                  padding: "8px 12px",
                  minWidth: 210,
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 700, color: "#f2c76e", marginBottom: 4 }}>Nhiệm vụ</div>
                {hud.quests.map((q) => (
                  <div
                    key={q.questId}
                    style={{ color: q.completed ? "#69db7c" : "var(--text-primary)" }}
                  >
                    {q.completed ? "✓ " : "• "}
                    {q.title} ({Math.min(q.progress, q.targetCount)}/{q.targetCount})
                  </div>
                ))}
              </div>
            )}

            {/* Branching Dialogue overlay */}
            {hud?.dialogueText && (
              <div
                style={{
                  position: "absolute",
                  left: 24,
                  right: 24,
                  bottom: 16,
                  background: "rgba(12, 20, 20, 0.95)",
                  border: "1px solid var(--accent-gold)",
                  borderRadius: 10,
                  padding: "12px 16px",
                }}
              >
                <div style={{ fontWeight: 700, color: "#f2c76e", marginBottom: 4 }}>
                  {hud.dialogueSpeaker}
                </div>
                <div style={{ fontSize: 13.5, marginBottom: 8 }}>{hud.dialogueText}</div>
                {hud.dialogueChoices.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {hud.dialogueChoices.map((ch, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => activeRuntime()?.chooseDialogueOption(idx)}
                      >
                        [{idx + 1}] {ch.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    Nhấn phím E để tiếp tục
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              fontSize: 12,
              color: "var(--text-secondary)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span>Túi đồ (1–3):</span>
              {hud && hud.inventory.length > 0 ? (
                hud.inventory.map((slot, idx) => (
                  <button
                    key={slot.itemId}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => activeRuntime()?.useItemSlot(idx)}
                  >
                    [{idx + 1}] {slot.name} ×{slot.qty}
                  </button>
                ))
              ) : (
                <span style={{ color: "var(--text-muted)" }}>Trống</span>
              )}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-sm" onClick={() => activeRuntime()?.triggerAttack()}>
                Chém (J)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => activeRuntime()?.triggerSkill()}>
                Ngự Kiếm (K)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => activeRuntime()?.triggerAreaNova()}>
                Ngự Lôi (U)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => activeRuntime()?.triggerHeal()}>
                Hồi máu (L)
              </button>
              <button type="button" className="btn btn-sm btn-gold" onClick={() => activeRuntime()?.triggerInteract()}>
                Nói chuyện (E)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
