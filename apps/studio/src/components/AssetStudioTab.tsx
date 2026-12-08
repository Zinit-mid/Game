import { useEffect, useState } from "react";
import { studioApi } from "../api/bridge";
import type {
  AssetPreviewResult,
  CatalogAssetItem,
  GameProject,
  InstalledGameInfo,
} from "../types/game";

const GROUPS = [
  { id: "All", label: "Tất cả" },
  { id: "Character", label: "Nhân vật & NPC" },
  { id: "Monster", label: "Quái vật" },
  { id: "Boss", label: "Boss" },
  { id: "Image", label: "Hình ảnh 2D" },
  { id: "Model", label: "Mô hình 3D" },
  { id: "Map", label: "Bản đồ" },
  { id: "Audio", label: "Âm thanh" },
  { id: "Archive", label: "Gói lưu trữ" },
];

interface AssetStudioTabProps {
  project: GameProject;
  onProjectUpdated: (project: GameProject, notice?: string) => void;
  onNotify: (msg: string) => void;
}

export function AssetStudioTab({ project, onProjectUpdated, onNotify }: AssetStudioTabProps) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const [items, setItems] = useState<CatalogAssetItem[]>([]);
  const [selected, setSelected] = useState<CatalogAssetItem | null>(null);
  const [preview, setPreview] = useState<AssetPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [installedGames, setInstalledGames] = useState<InstalledGameInfo[]>([]);
  const [directions, setDirections] = useState(8);
  const [frameSize, setFrameSize] = useState(128);
  const [fps, setFps] = useState(10);
  const [pitch, setPitch] = useState(25);

  const refreshCatalog = async (q = query, g = group) => {
    setLoading(true);
    try {
      const list = await studioApi.listCatalogAssets(q, g);
      setItems(list);
      if (list.length > 0 && (!selected || !list.some((x) => x.id === selected.id))) {
        setSelected(list[0]);
      }
    } catch (e) {
      onNotify(`Lỗi tải kho tài nguyên: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshCatalog(query, group);
  }, [query, group]);

  useEffect(() => {
    if (!selected) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    studioApi.previewCatalogAsset(selected.id).then((res) => {
      if (!cancelled) setPreview(res);
    });
    return () => {
      cancelled = true;
    };
  }, [selected?.id]);

  const handleScanFolder = async () => {
    try {
      const report = await studioApi.pickAndScanFolder();
      if (!report) return;
      await refreshCatalog();
      onNotify(
        report.warnings.length > 0
          ? report.warnings[0]
          : `Đã quét xong ${report.scanned} tài nguyên vào thư viện TruTienDemo.`
      );
    } catch (e) {
      onNotify(`Lỗi quét thư mục: ${String(e)}`);
    }
  };

  const handleDiscoverGames = async () => {
    const games = await studioApi.discoverInstalledGames();
    setInstalledGames(games);
    onNotify(
      games.length > 0
        ? `Tìm thấy ${games.length} game đã cài (Steam/Epic).`
        : "Không tìm thấy thư mục game Steam/Epic hoặc đang chạy ở chế độ xem trước Web."
    );
  };

  const handleImportToProject = async () => {
    if (!selected) return;
    try {
      const env = await studioApi.importCatalogAssetToProject(selected.id);
      onProjectUpdated(env.project, `Đã đưa "${selected.name}" vào dự án game.`);
    } catch (e) {
      onNotify(`Không nhập được tài nguyên: ${String(e)}`);
    }
  };

  const handleRender3dSprites = async () => {
    if (!selected) return;
    try {
      const ref = await studioApi.render3dDirectionalSprites(
        selected.id,
        directions,
        frameSize,
        fps,
        pitch
      );
      const env = await studioApi.getActiveProject();
      onProjectUpdated(
        env.project,
        `Đã dựng sprite ${directions} hướng (${ref.name}) từ mô hình 3D và đưa thẳng vào dự án.`
      );
    } catch (e) {
      onNotify(`Lỗi dựng sprite từ 3D: ${String(e)}`);
    }
  };

  const handleLocalFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const ref = await studioApi.registerLocalWebFile(files[0]);
    const env = await studioApi.getActiveProject();
    onProjectUpdated(env.project, `Đã nạp tệp cục bộ "${ref.name}" vào dự án.`);
  };

  return (
    <div className="workspace">
      {/* Left: Filters + Project Assets */}
      <aside className="panel">
        <div className="panel-header">
          <span className="panel-title">Kho TruTienDemo Core</span>
          <span className="badge badge-jade">{items.length} mục</span>
        </div>
        <div className="panel-scroll">
          <div className="section-block">
            <button id="btn-scan-folder" type="button" className="btn btn-primary" onClick={handleScanFolder}>
              + Quét thư mục / Gói game
            </button>
            <button type="button" className="btn" onClick={handleDiscoverGames}>
              Tìm game đã cài (Steam/Epic)
            </button>
            <label className="btn" style={{ justifyContent: "center" }}>
              Nhập nhanh PNG / GLB từ máy
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.glb,.gltf,.wav,.ogg,.mp3"
                style={{ display: "none" }}
                onChange={(e) => void handleLocalFileUpload(e.target.files)}
              />
            </label>
          </div>

          <div className="section-block">
            <span className="section-label">Nhóm tài nguyên</span>
            {GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`list-item ${group === g.id ? "selected" : ""}`}
                onClick={() => setGroup(g.id)}
              >
                <span>{g.label}</span>
              </button>
            ))}
          </div>

          {installedGames.length > 0 && (
            <div className="section-block">
              <span className="section-label">Game đã cài ({installedGames.length})</span>
              {installedGames.slice(0, 6).map((game) => (
                <div key={game.install_dir} className="list-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                  <strong style={{ fontSize: 12 }}>{game.name}</strong>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{game.launcher}</span>
                </div>
              ))}
            </div>
          )}

          <div className="section-block">
            <span className="section-label">Tài nguyên đã gắn vào dự án ({project.assets.length})</span>
            {project.assets.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Chưa có tệp nào. Chọn mục bên giữa rồi bấm &ldquo;Đưa vào dự án game&rdquo;.
              </div>
            ) : (
              project.assets.map((a) => (
                <div key={a.id} className="list-item">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {a.name}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {a.kind} {a.directions ? `· ${a.directions} hướng` : ""}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* Center: Asset Catalog Table */}
      <section className="stage">
        <div className="stage-toolbar">
          <input
            id="asset-search"
            className="input"
            style={{ maxWidth: 360 }}
            placeholder="Tìm theo tên tệp, định dạng (png, glb, ctex, unity, vtf, mpk...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Hỗ trợ lõi <strong>TruTienDemo</strong>: UnityFS · Godot PCK/CTEX · Messiah MPK · VPK/VTF · ZIP/RAR · GLB/glTF
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          <table className="asset-table">
            <thead>
              <tr>
                <th>Tên tài nguyên</th>
                <th>Nhóm</th>
                <th>Định dạng</th>
                <th>Kích thước</th>
                <th>Nguồn</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 28, color: "var(--text-muted)" }}>
                    Đang tải danh mục từ SQLite...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "var(--text-muted)" }}>
                    Chưa có tài nguyên phù hợp. Bấm <strong>+ Quét thư mục / Gói game</strong> để nạp dữ liệu.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.id}
                    className={selected?.id === item.id ? "selected" : ""}
                    onClick={() => setSelected(item)}
                  >
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td>
                      <span className="badge">{item.group_label}</span>
                    </td>
                    <td>
                      <span className="badge badge-jade">{item.format.toUpperCase()}</span>
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {item.size >= 1024 * 1024
                        ? `${(item.size / (1024 * 1024)).toFixed(2)} MB`
                        : `${Math.max(1, Math.round(item.size / 1024))} KB`}
                    </td>
                    <td
                      style={{
                        color: "var(--text-muted)",
                        maxWidth: 320,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                      title={item.origin_display}
                    >
                      {item.origin_display}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="stage-footer">
          <span>Lõi đọc chỉ đọc (Read-only): không sửa đổi tệp game gốc.</span>
          <span>SQLite Catalog · Tự chuyển PNG / GLB / WAV khi đưa vào dự án</span>
        </div>
      </section>

      {/* Right: Inspector + 3D->2D Directional Sprite Baker */}
      <aside className="panel panel-right">
        <div className="panel-header">
          <span className="panel-title">Xem trước &amp; Nhập dự án</span>
        </div>
        <div className="panel-scroll">
          {!selected ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>
              Chọn một tài nguyên trong danh sách để xem trước và đưa vào dự án game.
            </div>
          ) : (
            <>
              <div className="preview-box">
                {preview?.kind === "image" && preview.data_url ? (
                  <img src={preview.data_url} alt={selected.name} />
                ) : preview?.kind === "model" ? (
                  <div style={{ textAlign: "center", padding: 10 }}>
                    <div className="badge badge-gold" style={{ marginBottom: 8 }}>
                      Mô hình 3D ({selected.format.toUpperCase()})
                    </div>
                    <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {preview.message}
                    </p>
                  </div>
                ) : (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", fontSize: 12 }}>
                    {preview?.message || selected.detail || "Tài nguyên sẵn sàng nhập vào dự án."}
                  </div>
                )}
              </div>

              <div className="section-block">
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{selected.name}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  {preview?.width && preview?.height
                    ? `${preview.width} × ${preview.height} px · `
                    : ""}
                  {selected.group_label}
                </div>
                <button
                  id="btn-import-to-project"
                  type="button"
                  className="btn btn-primary"
                  onClick={handleImportToProject}
                >
                  Đưa vào dự án game →
                </button>
              </div>

              {selected.convertible_model && (
                <div
                  className="section-block"
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <span className="section-label">Dựng Sprite 2D/2.5D từ mô hình 3D</span>
                  <div className="field-row">
                    <div className="field">
                      <label>Số hướng</label>
                      <select
                        className="select"
                        value={directions}
                        onChange={(e) => setDirections(Number(e.target.value))}
                      >
                        <option value={4}>4 hướng</option>
                        <option value={8}>8 hướng</option>
                        <option value={16}>16 hướng</option>
                        <option value={32}>32 hướng</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Ô (px)</label>
                      <select
                        className="select"
                        value={frameSize}
                        onChange={(e) => setFrameSize(Number(e.target.value))}
                      >
                        <option value={64}>64 px</option>
                        <option value={128}>128 px</option>
                        <option value={256}>256 px</option>
                      </select>
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label>FPS</label>
                      <input
                        className="input"
                        type="number"
                        min={1}
                        max={60}
                        value={fps}
                        onChange={(e) => setFps(Number(e.target.value))}
                      />
                    </div>
                    <div className="field">
                      <label>Góc nghiêng (°)</label>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={65}
                        value={pitch}
                        onChange={(e) => setPitch(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <button
                    id="btn-bake-3d-sprites"
                    type="button"
                    className="btn btn-gold"
                    style={{ whiteSpace: "normal", justifyContent: "center", textAlign: "center" }}
                    onClick={handleRender3dSprites}
                  >
                    Dựng sheet {directions} hướng vào dự án
                  </button>
                </div>
              )}

              {preview?.metadata && (
                <div className="section-block">
                  <span className="section-label">Metadata mô hình</span>
                  <pre className="code-block">{JSON.stringify(preview.metadata, null, 2)}</pre>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
