import { useEffect, useState } from "react";
import { isTauriDesktop, studioApi } from "./api/bridge";
import { ActorEditorTab } from "./components/ActorEditorTab";
import { AssetStudioTab } from "./components/AssetStudioTab";
import { ExportModal } from "./components/ExportModal";
import { MapEditorTab } from "./components/MapEditorTab";
import { PlaytestModal } from "./components/PlaytestModal";
import { RpgDataTab } from "./components/RpgDataTab";
import { StudioTab, TopBar } from "./components/TopBar";
import type { GameProject, ViewMode } from "./types/game";

export function App() {
  const [project, setProject] = useState<GameProject | null>(null);
  const [projectDir, setProjectDir] = useState("");
  const [activeTab, setActiveTab] = useState<StudioTab>("map");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPlaytest, setShowPlaytest] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    studioApi.getActiveProject().then((env) => {
      setProject(env.project);
      setProjectDir(env.project_dir);
    });
  }, []);

  const handleProjectChange = (next: GameProject) => {
    setProject(next);
    setDirty(true);
  };

  const handleViewModeChange = (mode: ViewMode) => {
    if (!project) return;
    setProject({ ...project, view_mode: mode });
    setDirty(true);
    if (mode === "scene3_d") {
      notify(
        "Đã bật chế độ Cảnh 3D (Three.js nhúng + nạp mô hình .glb + Bevy 3D Native). Giữ chuột phải hoặc Shift để xoay góc nhìn!"
      );
    }
  };

  const handleSave = async () => {
    if (!project) return;
    setSaving(true);
    try {
      const env = await studioApi.saveActiveProject(project);
      setProject(env.project);
      setProjectDir(env.project_dir);
      setDirty(false);
      notify(
        env.warnings.length > 0
          ? `Đã lưu dự án (${env.warnings.length} cảnh báo: ${env.warnings[0]})`
          : "Đã lưu dự án game thành công."
      );
    } catch (e) {
      notify(`Lỗi khi lưu: ${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  if (!project) {
    return (
      <div className="studio-shell" style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "var(--text-secondary)" }}>Đang khởi tạo Tru Tiên Game Studio...</div>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      <TopBar
        projectName={project.name}
        projectDir={projectDir}
        viewMode={project.view_mode}
        activeTab={activeTab}
        dirty={dirty}
        saving={saving}
        isDesktop={isTauriDesktop()}
        onTabChange={setActiveTab}
        onViewModeChange={handleViewModeChange}
        onSave={() => void handleSave()}
        onPlaytest={() => setShowPlaytest(true)}
        onOpenExport={() => setShowExport(true)}
      />

      {activeTab === "assets" && (
        <AssetStudioTab
          project={project}
          onProjectUpdated={(next, notice) => {
            setProject(next);
            setDirty(false);
            if (notice) notify(notice);
          }}
          onNotify={notify}
        />
      )}

      {activeTab === "map" && (
        <MapEditorTab project={project} onChange={handleProjectChange} />
      )}

      {activeTab === "actors" && (
        <ActorEditorTab project={project} onChange={handleProjectChange} />
      )}

      {activeTab === "rpg" && (
        <RpgDataTab project={project} onChange={handleProjectChange} />
      )}

      {showPlaytest && (
        <PlaytestModal
          project={project}
          onClose={() => setShowPlaytest(false)}
          onNotify={notify}
        />
      )}

      {showExport && (
        <ExportModal
          project={project}
          onClose={() => setShowExport(false)}
          onNotify={notify}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
