import { useState } from "react";
import { studioApi } from "../api/bridge";
import type { ExportReport, GameProject } from "../types/game";

interface ExportModalProps {
  project: GameProject;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({ project, onClose, onNotify }: ExportModalProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<ExportReport | null>(null);

  const runExport = async (target: "web" | "bevy" | "godot") => {
    setBusy(target);
    try {
      const res = await studioApi.exportGame(target, project);
      if (res) {
        setReport(res);
        onNotify(`Xuất thành công: ${res.target}`);
      }
    } catch (e) {
      onNotify(`Lỗi xuất game: ${String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-card-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <strong>Xuất game độc lập &amp; Dự án Engine — {project.name}</strong>
          <button id="btn-close-export" type="button" className="btn btn-sm" onClick={onClose}>
            Đóng
          </button>
        </div>
        <div className="modal-body">
          <div className="export-grid">
            <div className="export-option">
              <div>
                <span className="badge badge-jade" style={{ marginBottom: 8 }}>
                  Chơi ngay tức thì
                </span>
                <h3>HTML5 / WebGL Độc lập</h3>
                <p style={{ marginTop: 6 }}>
                  Xuất <code>index.html</code> + <code>runtime.js</code> + <code>assets/</code> tự chạy
                  trên mọi trình duyệt (2D &amp; 2.5D Isometric, sẵn đường Three.js 3D).
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy !== null}
                onClick={() => void runExport("web")}
              >
                {busy === "web" ? "Đang xuất..." : "Xuất bản Web độc lập"}
              </button>
            </div>

            <div className="export-option">
              <div>
                <span className="badge badge-gold" style={{ marginBottom: 8 }}>
                  Hiệu năng Native
                </span>
                <h3>Bevy Native (.exe)</h3>
                <p style={{ marginTop: 6 }}>
                  Đóng gói <code>project.json</code> + tài nguyên cùng tệp thực thi{" "}
                  <code>bevy-runtime</code> để phát hành game native mượt cho 2.5D &amp; 3D nặng.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-gold"
                disabled={busy !== null}
                onClick={() => void runExport("bevy")}
              >
                {busy === "bevy" ? "Đang xuất..." : "Xuất gói Bevy Native"}
              </button>
            </div>

            <div className="export-option">
              <div>
                <span className="badge" style={{ marginBottom: 8 }}>
                  Mở rộng tùy biến
                </span>
                <h3>Dự án Godot 4</h3>
                <p style={{ marginTop: 6 }}>
                  Sinh <code>project.godot</code>, cảnh <code>Main.tscn</code>, script nạp{" "}
                  <code>project.json</code> và toàn bộ tài nguyên để mở trực tiếp trong Godot 4.3+.
                </p>
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                onClick={() => void runExport("godot")}
              >
                {busy === "godot" ? "Đang xuất..." : "Xuất sang Godot 4"}
              </button>
            </div>
          </div>

          {report && (
            <div
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--accent-jade)",
                borderRadius: 9,
                padding: 12,
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              <strong>Kết quả: {report.target}</strong>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Đầu ra: <code>{report.entry_file}</code> ({report.copied_assets} tài nguyên đi kèm)
              </div>
              {report.notes.map((n, i) => (
                <div key={i} style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  • {n}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
