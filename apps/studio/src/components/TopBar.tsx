import type { ViewMode } from "../types/game";

export type StudioTab = "assets" | "map" | "actors" | "rpg";

interface TopBarProps {
  projectName: string;
  projectDir: string;
  viewMode: ViewMode;
  activeTab: StudioTab;
  dirty: boolean;
  saving: boolean;
  isDesktop: boolean;
  onTabChange: (tab: StudioTab) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onSave: () => void;
  onPlaytest: () => void;
  onOpenExport: () => void;
}

export function TopBar({
  projectName,
  projectDir,
  viewMode,
  activeTab,
  dirty,
  saving,
  isDesktop,
  onTabChange,
  onViewModeChange,
  onSave,
  onPlaytest,
  onOpenExport,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand-group">
        <div className="brand-mark" aria-hidden="true">
          TT
        </div>
        <div className="brand-meta">
          <div className="brand-title">
            {projectName} {dirty ? "•" : ""}
          </div>
          <div className="brand-subtitle" title={projectDir}>
            {isDesktop ? "Tauri Desktop · Rust Core" : "Chế độ xem trước Web"} · {projectDir}
          </div>
        </div>
      </div>

      <nav className="nav-tabs" aria-label="Phân khu làm việc">
        <button
          id="tab-assets"
          type="button"
          className={`nav-tab ${activeTab === "assets" ? "active" : ""}`}
          onClick={() => onTabChange("assets")}
        >
          1. Kho tài nguyên
        </button>
        <button
          id="tab-map"
          type="button"
          className={`nav-tab ${activeTab === "map" ? "active" : ""}`}
          onClick={() => onTabChange("map")}
        >
          2. Bản đồ &amp; Tileset
        </button>
        <button
          id="tab-actors"
          type="button"
          className={`nav-tab ${activeTab === "actors" ? "active" : ""}`}
          onClick={() => onTabChange("actors")}
        >
          3. Nhân vật
        </button>
        <button
          id="tab-rpg"
          type="button"
          className={`nav-tab ${activeTab === "rpg" ? "active" : ""}`}
          onClick={() => onTabChange("rpg")}
        >
          4. Kỹ năng &amp; Hội thoại
        </button>
      </nav>

      <div className="topbar-actions">
        <div className="segmented" role="group" aria-label="Chế độ hiển thị">
          <button
            type="button"
            className={viewMode === "top_down2_d" ? "active" : ""}
            onClick={() => onViewModeChange("top_down2_d")}
          >
            2D
          </button>
          <button
            type="button"
            className={viewMode === "isometric25_d" ? "active" : ""}
            onClick={() => onViewModeChange("isometric25_d")}
          >
            2.5D
          </button>
          <button
            type="button"
            className={viewMode === "scene3_d" ? "active" : ""}
            onClick={() => onViewModeChange("scene3_d")}
            title="Sẵn sàng cho Giai đoạn 3 (Three.js + Bevy 3D)"
          >
            3D
          </button>
        </div>

        <button id="btn-save" type="button" className="btn" onClick={onSave} disabled={saving}>
          {saving ? "Đang lưu..." : "Lưu"}
        </button>
        <button id="btn-playtest" type="button" className="btn btn-primary" onClick={onPlaytest}>
          ▶ Chạy thử
        </button>
        <button id="btn-export" type="button" className="btn btn-gold" onClick={onOpenExport}>
          Xuất game
        </button>
      </div>
    </header>
  );
}
