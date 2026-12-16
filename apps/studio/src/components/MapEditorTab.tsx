import drawFigure from "../runtime/figure.js";
import drawTerrain from "../runtime/terrain.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { studioApi } from "../api/bridge";
import { Studio3DEditorViewport } from "../runtime/scene3d";
import type { EntityPlacement, GameMap, GameProject, TileDef } from "../types/game";

type EditorTool = "fill" | "paint" | "erase" | "entity" | "select";

interface MapEditorTabProps {
  project: GameProject;
  onChange: (project: GameProject) => void;
}

export function MapEditorTab({ project, onChange }: MapEditorTabProps) {
  const [activeMapId, setActiveMapId] = useState(project.start_map_id || project.maps[0]?.id || "");
  const [activeLayerIndex, setActiveLayerIndex] = useState(0);
  const [tool, setTool] = useState<EditorTool>("paint");
  const [selectedTileId, setSelectedTileId] = useState(project.tile_palette[0]?.id ?? 1);
  const [spawnActorId, setSpawnActorId] = useState(
    project.actors.find((a) => a.role !== "player")?.id || project.actors[0]?.id || ""
  );
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(0.85);
  const [loadedTilesets, setLoadedTilesets] = useState<Map<string, HTMLImageElement>>(new Map());
  const [glbUrls, setGlbUrls] = useState<Map<string, string>>(new Map());
  const [tilesetTick, setTilesetTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage3dRef = useRef<HTMLDivElement | null>(null);
  const viewport3dRef = useRef<Studio3DEditorViewport | null>(null);
  const pickerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [radius, setRadius] = useState(0);
  type Stroke = { map: string; layer: number; before: number[]; after: number[] };
  const undo = useRef<Stroke[]>([]);
  const redo = useRef<Stroke[]>([]);
  const stroke = useRef<Stroke | null>(null);
  const paintingRef = useRef(false);
  const applyToolRef = useRef<(cell: { x: number; y: number }, isClick: boolean) => void>(() => {});

  const activeMap = useMemo<GameMap | undefined>(
    () => project.maps.find((m) => m.id === activeMapId) || project.maps[0],
    [project.maps, activeMapId]
  );

  const tileById = useMemo(
    () => new Map(project.tile_palette.map((t) => [t.id, t])),
    [project.tile_palette]
  );
  const actorById = useMemo(
    () => new Map(project.actors.map((a) => [a.id, a])),
    [project.actors]
  );
  const selectedTile = useMemo(
    () => tileById.get(selectedTileId) || project.tile_palette[0],
    [tileById, selectedTileId, project.tile_palette]
  );
  const selectedEntity = useMemo(
    () => activeMap?.entities.find((e) => e.id === selectedEntityId) || null,
    [activeMap, selectedEntityId]
  );

  const imageAssets = useMemo(
    () =>
      project.assets.filter(
        (a) => a.kind === "tileset" || a.kind === "image" || a.kind === "sprite_sheet"
      ),
    [project.assets]
  );
  const modelAssets = useMemo(
    () => project.assets.filter((a) => a.kind === "model3_d"),
    [project.assets]
  );
  const audioAssets = useMemo(
    () => project.assets.filter((a) => a.kind === "audio"),
    [project.assets]
  );

  const isIso = project.view_mode === "isometric25_d";
  const is3d = project.view_mode === "scene3_d";

  // Load tileset images & 3D GLB assets for live canvas/Three.js rendering
  useEffect(() => {
    let cancelled = false;
    const loadAll = async () => {
      const next = new Map<string, HTMLImageElement>();
      for (const asset of imageAssets) {
        const url = await studioApi.readProjectAssetDataUrl(asset.relative_path);
        if (!url || cancelled) continue;
        const img = new Image();
        img.onload = () => {
          if (!cancelled) setTilesetTick((t) => t + 1);
        };
        img.src = url;
        next.set(asset.id, img);
      }
      if (!cancelled) setLoadedTilesets(next);

      const nextGlb = new Map<string, string>();
      for (const model of modelAssets) {
        const url = await studioApi.readProjectAssetDataUrl(model.relative_path);
        if (url && !cancelled) nextGlb.set(model.id, url);
      }
      if (!cancelled) setGlbUrls(nextGlb);
    };
    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [imageAssets, modelAssets]);

  const updateMap = (updater: (map: GameMap) => GameMap) => {
    if (!activeMap) return;
    onChange({
      ...project,
      maps: project.maps.map((m) => (m.id === activeMap.id ? updater(m) : m)),
    });
  };

  const updateTileDef = (tileId: number, updater: (t: TileDef) => TileDef) => {
    onChange({
      ...project,
      tile_palette: project.tile_palette.map((t) => (t.id === tileId ? updater(t) : t)),
    });
  };

  const handleUploadTileset = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedTile) return;
    const ref = await studioApi.registerLocalWebFile(files[0], "tileset");
    onChange({
      ...project,
      assets: [...project.assets, ref],
      tile_palette: project.tile_palette.map((t) =>
        t.id === selectedTile.id ? { ...t, asset_id: ref.id, tile_col: 0, tile_row: 0 } : t
      ),
    });
  };

  const handleAddTile = () => {
    const nextId = Math.max(0, ...project.tile_palette.map((t) => t.id)) + 1;
    const newTile: TileDef = {
      id: nextId,
      name: `Ô địa hình ${nextId}`,
      kind: "ground",
      color: "#4a7357",
      accent_color: "#699c79",
      solid: false,
      elevation: 0,
      asset_id: selectedTile?.asset_id ?? imageAssets[0]?.id ?? null,
      tile_col: 0,
      tile_row: 0,
      tile_src_size: selectedTile?.tile_src_size ?? 32,
    };
    onChange({ ...project, tile_palette: [...project.tile_palette, newTile] });
    setSelectedTileId(nextId);
    setTool("paint");
  };

  const handleAddMap = () => {
    const idx = project.maps.length + 1;
    const width = 16;
    const height = 12;
    const newMap: GameMap = {
      id: `map_${Date.now()}`,
      name: `Bản đồ mới ${idx}`,
      width,
      height,
      ambient_color: "#15211f",
      bgm_asset_id: null,
      layers: [
        {
          id: "layer_ground",
          name: "Mặt đất",
          kind: "ground",
          visible: true,
          cells: new Array<number>(width * height).fill(1),
        },
        {
          id: "layer_decor",
          name: "Cảnh vật & Vật cản",
          kind: "decor",
          visible: true,
          cells: new Array<number>(width * height).fill(0),
        },
      ],
      entities: [],
      portals: [],
      spawn_x: 4.5,
      spawn_y: 6.5,
    };
    onChange({ ...project, maps: [...project.maps, newMap] });
    setActiveMapId(newMap.id);
    setSelectedEntityId(null);
  };

  // Draw visual Tileset Grid Picker for currently selected tile
  useEffect(() => {
    const canvas = pickerCanvasRef.current;
    if (!canvas || !selectedTile?.asset_id) return;
    const img = loadedTilesets.get(selectedTile.asset_id);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const srcSize = Math.max(8, selectedTile.tile_src_size || 32);
    const cols = Math.max(1, Math.floor(img.naturalWidth / srcSize));
    const rows = Math.max(1, Math.floor(img.naturalHeight / srcSize));
    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight, 2);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, dw, dh);

    // Grid overlay
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * srcSize * scale, 0);
      ctx.lineTo(c * srcSize * scale, rows * srcSize * scale);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * srcSize * scale);
      ctx.lineTo(cols * srcSize * scale, r * srcSize * scale);
      ctx.stroke();
    }

    // Highlight active cell
    ctx.strokeStyle = "#38bfa9";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(
      selectedTile.tile_col * srcSize * scale + 1,
      selectedTile.tile_row * srcSize * scale + 1,
      srcSize * scale - 2,
      srcSize * scale - 2
    );
  }, [selectedTile, loadedTilesets, tilesetTick]);

  const handlePickerClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = pickerCanvasRef.current;
    if (!canvas || !selectedTile?.asset_id) return;
    const img = loadedTilesets.get(selectedTile.asset_id);
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const sy = ((e.clientY - rect.top) * canvas.height) / rect.height;
    const srcSize = Math.max(8, selectedTile.tile_src_size || 32);
    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight, 2);
    const col = Math.floor(sx / (srcSize * scale));
    const row = Math.floor(sy / (srcSize * scale));
    const maxCol = Math.max(0, Math.floor(img.naturalWidth / srcSize) - 1);
    const maxRow = Math.max(0, Math.floor(img.naturalHeight / srcSize) - 1);
    if (col >= 0 && col <= maxCol && row >= 0 && row <= maxRow) {
      updateTileDef(selectedTile.id, (t) => ({ ...t, tile_col: col, tile_row: row }));
    }
  };

  const screenToCell = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || !activeMap) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) * canvas.width) / rect.width;
    const sy = ((clientY - rect.top) * canvas.height) / rect.height;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;

    if (isIso) {
      const tw = (project.iso_tile_width || 68) * zoom;
      const th = (project.iso_tile_height || 34) * zoom;
      const ox = cx - (activeMap.width - activeMap.height) * tw * 0.25;
      const oy = cy - (activeMap.width + activeMap.height) * th * 0.25;
      const dx = sx - ox;
      const dy = sy - oy;
      const gx = Math.floor((dx / (tw * 0.5) + dy / (th * 0.5)) * 0.5);
      const gy = Math.floor((dy / (th * 0.5) - dx / (tw * 0.5)) * 0.5);
      if (gx < 0 || gy < 0 || gx >= activeMap.width || gy >= activeMap.height) return null;
      return { x: gx, y: gy };
    }

    const ts = (project.tile_size || 48) * zoom;
    const startX = cx - activeMap.width * ts * 0.5;
    const startY = cy - activeMap.height * ts * 0.5;
    const gx = Math.floor((sx - startX) / ts);
    const gy = Math.floor((sy - startY) / ts);
    if (gx < 0 || gy < 0 || gx >= activeMap.width || gy >= activeMap.height) return null;
    return { x: gx, y: gy };
  };

  const restoreStroke = (forward: boolean) => {
    if (!activeMap || paintingRef.current) return;
    const source = forward ? redo.current : undo.current;
    const entry = source.at(-1);
    if (!entry || entry.map !== activeMap.id) return;
    const layer = activeMap.layers[entry.layer];
    if (!layer || layer.cells !== (forward ? entry.before : entry.after)) return;
    source.pop();
    (forward ? undo.current : redo.current).push(entry);
    setActiveLayerIndex(entry.layer);
    updateMap(m => ({ ...m, layers: m.layers.map((l,i) => i === entry.layer
      ? { ...l, cells: forward ? entry.after : entry.before } : l) }));
  };

  useEffect(() => {
    undo.current = [];
    redo.current = [];
    stroke.current = null;
  }, [activeMap?.id]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented ||
          (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable]"))) return;
      const k = event.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      event.preventDefault();
      restoreStroke(k === "y" || event.shiftKey);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const applyToolAt = (cell: { x: number; y: number }, isClick: boolean) => {
    if (!activeMap) return;
    if (tool === "paint" || tool === "erase" || tool === "fill") {
      if (isClick) stroke.current = null;
      const layer = activeMap.layers[activeLayerIndex];
      if (!layer?.visible) return;
      const value = tool === "erase" ? 0 : selectedTileId;
      const { width, height } = activeMap;
      const cells = paintRegion(layer.cells, width, height, cell.x, cell.y, value, radius, tool === "fill");
      if (!cells) return;
      if (!stroke.current || stroke.current.after !== layer.cells || stroke.current.layer !== activeLayerIndex) {
        stroke.current = { map: activeMap.id, layer: activeLayerIndex, before: layer.cells, after: cells };
        undo.current.push(stroke.current);
        const limit = Math.max(1, Math.min(40, Math.floor(2000000 / cells.length)));
        while (undo.current.length > limit) undo.current.shift();
      } else {
        stroke.current.after = cells;
      }
      redo.current = [];
      updateMap(m => ({ ...m, layers: m.layers.map((l,i) =>
        i === activeLayerIndex ? { ...l, cells } : l) }));
    } else if (tool === "entity" && isClick) {
      const actor = actorById.get(spawnActorId);
      if (!actor) return;
      const newEnt: EntityPlacement = {
        id: `ent_${Date.now()}`,
        actor_id: actor.id,
        name: actor.name,
        x: cell.x + 0.5,
        y: cell.y + 0.5,
        z: 0,
        model_scale: actor.role === "boss" ? 1.35 : 1,
        model_rotation_y: 0,
        facing: 4,
        patrol_radius: actor.role === "npc" ? 0 : 2.2,
        dialogue: actor.default_dialogue.slice(),
        dialogue_tree_id: actor.role === "npc" ? project.dialogues[0]?.id ?? null : null,
        respawn_seconds: actor.role === "boss" ? 30 : 14,
      };
      updateMap((m) => ({ ...m, entities: [...m.entities, newEnt] }));
      setSelectedEntityId(newEnt.id);
    } else if (tool === "select" && isClick) {
      const found = activeMap.entities.find(
        (e) => Math.hypot(e.x - (cell.x + 0.5), e.y - (cell.y + 0.5)) < 0.9
      );
      setSelectedEntityId(found ? found.id : null);
    }
  };

  applyToolRef.current = applyToolAt;

  // Mount / destroy Three.js 3D Scene Editor when view_mode === "scene3_d"
  useEffect(() => {
    if (!is3d || !stage3dRef.current) return;
    const vp = new Studio3DEditorViewport(
      stage3dRef.current,
      (cell) => applyToolRef.current(cell, true),
      (cell) => setHoverCell(cell)
    );
    viewport3dRef.current = vp;
    const onResize = () => vp.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      vp.destroy();
      viewport3dRef.current = null;
    };
  }, [is3d]);

  useEffect(() => {
    if (!is3d || !viewport3dRef.current || !activeMap) return;
    viewport3dRef.current.syncScene(project, activeMap, selectedEntityId, loadedTilesets, glbUrls);
  }, [is3d, project, activeMap, selectedEntityId, loadedTilesets, glbUrls, tilesetTick]);

  // Render map canvas with real tileset image textures
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeMap) return;
    const parent = canvas.parentElement;
    if (parent) {
      canvas.width = Math.max(640, parent.clientWidth);
      canvas.height = Math.max(420, parent.clientHeight);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = activeMap.ambient_color || "#0e1615";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    const ts = (project.tile_size || 48) * zoom;
    const tw = (project.iso_tile_width || 68) * zoom;
    const th = (project.iso_tile_height || 34) * zoom;
    const isoOy = cy - (activeMap.width + activeMap.height) * th * 0.25;
    const topStartX = cx - activeMap.width * ts * 0.5;
    const topStartY = cy - activeMap.height * ts * 0.5;

    const toScreen = (wx: number, wy: number) =>
      isIso
        ? { sx: cx - (activeMap.width - activeMap.height) * tw * 0.25 + (wx - wy) * (tw * 0.5), sy: isoOy + (wx + wy) * (th * 0.5) }
        : { sx: topStartX + wx * ts, sy: topStartY + wy * ts };

    const drawIsoTile = (sx: number, sy: number, def: TileDef, elevPx: number) => {
      const hw = tw * 0.5;
      const hh = th * 0.5;
      if (elevPx > 0) {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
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

      const img = def.asset_id ? loadedTilesets.get(def.asset_id) : undefined;
      if (img && img.complete && img.naturalWidth > 0) {
        const srcSize = Math.max(8, def.tile_src_size || 32);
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
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    };

    for (const layer of activeMap.layers) {
      if (!layer.visible) continue;
      for (let y = 0; y < activeMap.height; y++) {
        for (let x = 0; x < activeMap.width; x++) {
          const tid = layer.cells[y * activeMap.width + x];
          if (tid === 0) continue;
          const def = tileById.get(tid);
          if (!def) continue;

          if (isIso) {
            const p = toScreen(x + 0.5, y + 0.5);
            const elev =
              layer.kind === "decor"
                ? Math.max(12, def.elevation * 18 * zoom)
                : Math.max(0, def.elevation * 10 * zoom);
            if (!def.asset_id) drawTerrain(ctx, def, p.sx, p.sy, tw, th, true, x, y, elev);
            else drawIsoTile(p.sx, p.sy, def, elev);
          } else {
            const p = toScreen(x, y);
            const img = def.asset_id ? loadedTilesets.get(def.asset_id) : undefined;
            const pad = layer.kind === "decor" ? ts * 0.08 : 0;
            if (img && img.complete && img.naturalWidth > 0) {
              const srcSize = Math.max(8, def.tile_src_size || 32);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(
                img,
                def.tile_col * srcSize,
                def.tile_row * srcSize,
                srcSize,
                srcSize,
                p.sx + pad,
                p.sy + pad,
                ts - pad * 2,
                ts - pad * 2
              );
              ctx.strokeStyle = "rgba(255,255,255,0.05)";
              ctx.strokeRect(p.sx, p.sy, ts, ts);
            } else if (!def.asset_id) {
              drawTerrain(ctx, def, p.sx + ts/2, p.sy + ts/2, ts, ts, false, x, y, 0);
            } else if (layer.kind === "decor") {
              ctx.fillStyle = def.color;
              ctx.fillRect(p.sx + ts * 0.1, p.sy + ts * 0.06, ts * 0.8, ts * 0.86);
              ctx.fillStyle = def.accent_color;
              ctx.fillRect(p.sx + ts * 0.1, p.sy + ts * 0.06, ts * 0.8, ts * 0.22);
            } else {
              ctx.fillStyle = def.color;
              ctx.fillRect(p.sx, p.sy, ts, ts);
              ctx.strokeStyle = "rgba(255,255,255,0.06)";
              ctx.strokeRect(p.sx, p.sy, ts, ts);
            }
          }
        }
      }
    }

    // Spawn point
    const sp = toScreen(activeMap.spawn_x, activeMap.spawn_y);
    ctx.strokeStyle = "#38bfa9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.sx, sp.sy, 11 * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#38bfa9";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SPAWN", sp.sx, sp.sy - 14 * zoom);

    // Portals
    for (const portal of activeMap.portals) {
      const pp = toScreen(portal.x + 0.5, portal.y + 0.5);
      ctx.strokeStyle = "#5bd6c5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pp.sx, pp.sy, 15 * zoom, 9 * zoom, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#a5f0e5";
      ctx.fillText(portal.name, pp.sx, pp.sy + 18 * zoom);
    }

    // Entities
    for (const ent of activeMap.entities) {
      const actor = actorById.get(ent.actor_id);
      const ep = toScreen(ent.x, ent.y);
      const r = (actor?.role === "boss" ? 16 : 12) * zoom;
      if (ent.id === selectedEntityId) {
        ctx.strokeStyle = "#ffe29a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ep.sx, ep.sy, r*1.5, r*.55, 0, 0, Math.PI*2);
        ctx.stroke();
      }
      drawFigure(ctx, ep.sx, ep.sy, r*3.3, ent.name, actor?.color || "#d9a441",
        actor?.accent_color || "#fff", ent.facing * Math.PI * 2 / Math.max(1, actor?.sprite.directions || 8),
        0, actor?.role === "boss");
      ctx.fillStyle = "#ecf3ef";
      ctx.font = "600 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ent.name, ep.sx, ep.sy - r * 3.6);
    }

    // Hover outline
    if (hoverCell) {
      if (isIso) {
        const hp = toScreen(hoverCell.x + 0.5, hoverCell.y + 0.5);
        const hw = tw * 0.5;
        const hh = th * 0.5;
        ctx.fillStyle = "rgba(56, 191, 169, 0.24)";
        ctx.beginPath();
        ctx.moveTo(hp.sx, hp.sy - hh);
        ctx.lineTo(hp.sx + hw, hp.sy);
        ctx.lineTo(hp.sx, hp.sy + hh);
        ctx.lineTo(hp.sx - hw, hp.sy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#38bfa9";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const hp = toScreen(hoverCell.x, hoverCell.y);
        ctx.fillStyle = "rgba(56, 191, 169, 0.2)";
        ctx.fillRect(hp.sx, hp.sy, ts, ts);
        ctx.strokeStyle = "#38bfa9";
        ctx.lineWidth = 2;
        ctx.strokeRect(hp.sx + 1, hp.sy + 1, ts - 2, ts - 2);
      }
    }
  }, [
    activeMap,
    project.view_mode,
    project.tile_size,
    project.iso_tile_width,
    project.iso_tile_height,
    tileById,
    actorById,
    selectedEntityId,
    hoverCell,
    zoom,
    isIso,
    loadedTilesets,
    tilesetTick,
  ]);

  if (!activeMap) return null;

  return (
    <div className="workspace">
      {/* Left: Maps, Layers, Palette */}
      <aside className="panel">
        <div className="panel-header">
          <span className="panel-title">Bản đồ &amp; Bảng vẽ</span>
          <div style={{ display: "flex", gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={handleAddTile}>
              + Ô
            </button>
            <button type="button" className="btn btn-sm" onClick={handleAddMap}>
              + Map
            </button>
          </div>
        </div>
        <div className="panel-scroll">
          <div className="section-block">
            <span className="section-label">Danh sách bản đồ ({project.maps.length})</span>
            {project.maps.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`list-item ${m.id === activeMap.id ? "selected" : ""}`}
                onClick={() => {
                  setActiveMapId(m.id);
                  setSelectedEntityId(null);
                }}
              >
                <span style={{ fontWeight: 600 }}>{m.name}</span>
                <span className="badge">
                  {m.width}×{m.height}
                </span>
              </button>
            ))}
          </div>

          <div className="section-block">
            <span className="section-label">Lớp bản đồ</span>
            {activeMap.layers.map((layer, idx) => (
              <div
                key={layer.id}
                className={`list-item ${idx === activeLayerIndex ? "selected" : ""}`}
                onClick={() => setActiveLayerIndex(idx)}
              >
                <span>{layer.name}</span>
                <input
                  type="checkbox"
                  checked={layer.visible}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    updateMap((m) => ({
                      ...m,
                      layers: m.layers.map((l, i) =>
                        i === idx ? { ...l, visible: e.target.checked } : l
                      ),
                    }))
                  }
                />
              </div>
            ))}
          </div>

          <div className="section-block">
            <span className="section-label">Ô địa hình &amp; Tileset</span>
            <div className="palette-grid">
              {project.tile_palette.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tile-chip ${selectedTileId === t.id && tool === "paint" ? "selected" : ""}`}
                  onClick={() => {
                    setSelectedTileId(t.id);
                    setTool("paint");
                  }}
                >
                  <span className="swatch" style={{ background: t.color }} />
                  <span style={{ minWidth: 0 }}>
                    <span className="tile-chip-title">{t.name}</span>
                    <span className="tile-chip-sub">
                      {t.asset_id ? `Ảnh [${t.tile_col},${t.tile_row}]` : "Màu"} · {t.solid ? "Chặn" : "Đi"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="section-block">
            <span className="section-label">Đặt NPC / Quái / Boss</span>
            <select
              className="select"
              value={spawnActorId}
              onChange={(e) => {
                setSpawnActorId(e.target.value);
                setTool("entity");
              }}
            >
              {project.actors
                .filter((a) => a.role !== "player")
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role.toUpperCase()})
                  </option>
                ))}
            </select>
            <button
              type="button"
              className={`btn btn-sm ${tool === "entity" ? "btn-primary" : ""}`}
              onClick={() => setTool("entity")}
            >
              + Bấm lên bản đồ để đặt thực thể
            </button>
          </div>
        </div>
      </aside>

      {/* Center: Interactive 2D/2.5D Canvas */}
      <section className="stage">
        <div className="stage-toolbar" style={{flexWrap:"wrap", height:"auto", gap:6}}>
          <div className="segmented">
            <select aria-label="Cỡ cọ và tẩy" style={{width:84}} value={radius} onChange={e => setRadius(Number(e.target.value))}>
              <option value={0}>1 × 1</option><option value={1}>3 × 3</option><option value={2}>5 × 5</option>
            </select>
            <button type="button" className={tool === "fill" ? "active" : ""} onClick={() => setTool("fill")}>Đổ vùng</button>
            <button type="button" title="Hoàn tác nét vẽ (Ctrl+Z)" onClick={() => restoreStroke(false)}>↶</button>
            <button type="button" title="Làm lại nét vẽ (Ctrl+Y)" onClick={() => restoreStroke(true)}>↷</button>
          </div>
          <div className="segmented">
            <button type="button" className={tool === "paint" ? "active" : ""} onClick={() => setTool("paint")}>
              Cọ vẽ
            </button>
            <button type="button" className={tool === "erase" ? "active" : ""} onClick={() => setTool("erase")}>
              Tẩy ô
            </button>
            <button type="button" className={tool === "entity" ? "active" : ""} onClick={() => setTool("entity")}>
              Đặt thực thể
            </button>
            <button type="button" className={tool === "select" ? "active" : ""} onClick={() => setTool("select")}>
              Chọn / Sửa
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="badge badge-jade">
              {project.view_mode === "isometric25_d"
                ? "2.5D Isometric (Tileset thật)"
                : project.view_mode === "scene3_d"
                  ? "Cảnh 3D (Three.js · Giữ chuột phải/Shift xoay)"
                  : "2D Top-Down (Tileset thật)"}
            </span>
            {!is3d && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                >
                  −
                </button>
                <span style={{ fontSize: 12, minWidth: 42, textAlign: "center" }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
                >
                  +
                </button>
              </>
            )}
          </div>
        </div>

        <div className="stage-canvas-wrap">
          {is3d ? (
            <div id="scene-3d-viewport" ref={stage3dRef} style={{ width: "100%", height: "100%" }} />
          ) : (
            <canvas
              ref={canvasRef}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                paintingRef.current = true;
                const cell = screenToCell(e.clientX, e.clientY);
                if (cell) applyToolAt(cell, true);
              }}
              onMouseMove={(e) => {
                const cell = screenToCell(e.clientX, e.clientY);
                setHoverCell(cell);
                if (paintingRef.current && cell && (tool === "paint" || tool === "erase")) {
                  applyToolAt(cell, false);
                }
              }}
              onMouseUp={() => {
                paintingRef.current = false;
              }}
              onMouseLeave={() => {
                paintingRef.current = false;
                setHoverCell(null);
              }}
            />
          )}
        </div>

        <div className="stage-footer">
          <span>
            Ô đang trỏ: {hoverCell ? `(${hoverCell.x}, ${hoverCell.y})` : "—"} · Lớp đang vẽ:{" "}
            <strong>{activeMap.layers[activeLayerIndex]?.name}</strong>
          </span>
          <span>
            {activeMap.entities.length} thực thể · {activeMap.portals.length} cổng dịch chuyển
          </span>
        </div>
      </section>

      {/* Right: Tileset Texture Picker + Map & Entity Inspector */}
      <aside className="panel panel-right">
        <div className="panel-header">
          <span className="panel-title">Tileset &amp; Thuộc tính</span>
        </div>
        <div className="panel-scroll">
          {/* Selected Tile & Visual Tileset Picker */}
          {selectedTile && (
            <div
              className="section-block"
              style={{
                padding: 10,
                borderRadius: 8,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <span className="section-label">Gắn ảnh Tileset cho ô: {selectedTile.name}</span>
              <div className="field">
                <label>Tệp ảnh Tileset</label>
                <select
                  className="select"
                  value={selectedTile.asset_id || ""}
                  onChange={(e) =>
                    updateTileDef(selectedTile.id, (t) => ({
                      ...t,
                      asset_id: e.target.value || null,
                    }))
                  }
                >
                  <option value="">(Chỉ dùng màu phẳng)</option>
                  {imageAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Cỡ ô ảnh (px)</label>
                  <input
                    className="input"
                    type="number"
                    min={8}
                    max={256}
                    value={selectedTile.tile_src_size || 32}
                    onChange={(e) =>
                      updateTileDef(selectedTile.id, (t) => ({
                        ...t,
                        tile_src_size: Math.max(8, Number(e.target.value)),
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Va chạm</label>
                  <select
                    className="select"
                    value={selectedTile.solid ? "1" : "0"}
                    onChange={(e) =>
                      updateTileDef(selectedTile.id, (t) => ({
                        ...t,
                        solid: e.target.value === "1",
                      }))
                    }
                  >
                    <option value="0">Đi qua được</option>
                    <option value="1">Chặn đường</option>
                  </select>
                </div>
              </div>

              {selectedTile.asset_id && (
                <div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
                    Bấm ô trên ảnh tileset để chọn vùng cắt (đang chọn cột {selectedTile.tile_col}, hàng {selectedTile.tile_row}):
                  </div>
                  <div
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 6,
                      padding: 6,
                      overflow: "auto",
                    }}
                  >
                    <canvas
                      ref={pickerCanvasRef}
                      width={256}
                      height={72}
                      style={{ cursor: "pointer", display: "block", width: "100%" }}
                      onClick={handlePickerClick}
                    />
                  </div>
                </div>
              )}

              <label className="btn btn-sm" style={{ justifyContent: "center" }}>
                + Nạp ảnh Tileset PNG từ máy
                <input
                  type="file"
                  accept=".png,.webp,.jpg,.jpeg"
                  style={{ display: "none" }}
                  onChange={(e) => void handleUploadTileset(e.target.files)}
                />
              </label>
            </div>
          )}

          {/* 3D Camera & Atmosphere Controls when in 3D mode */}
          {is3d && (
            <div
              className="section-block"
              style={{
                padding: 10,
                borderRadius: 8,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <span className="section-label">Cài đặt Cảnh 3D (Three.js &amp; Bevy 3D)</span>
              <div className="field-row">
                <div className="field">
                  <label>Góc nghiêng (°)</label>
                  <input
                    className="input"
                    type="number"
                    min={20}
                    max={80}
                    value={project.scene_3d?.camera_pitch_deg ?? 46}
                    onChange={(e) =>
                      onChange({
                        ...project,
                        scene_3d: { ...project.scene_3d, camera_pitch_deg: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Khoảng cách Cam</label>
                  <input
                    className="input"
                    type="number"
                    step={0.5}
                    min={6}
                    max={30}
                    value={project.scene_3d?.camera_distance ?? 13.5}
                    onChange={(e) =>
                      onChange({
                        ...project,
                        scene_3d: { ...project.scene_3d, camera_distance: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Màu nắng</label>
                  <input
                    className="input"
                    type="color"
                    style={{ height: 32, padding: 2 }}
                    value={project.scene_3d?.sun_color || "#fff3d6"}
                    onChange={(e) =>
                      onChange({
                        ...project,
                        scene_3d: { ...project.scene_3d, sun_color: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Màu sương mù</label>
                  <input
                    className="input"
                    type="color"
                    style={{ height: 32, padding: 2 }}
                    value={project.scene_3d?.fog_color || "#111b19"}
                    onChange={(e) =>
                      onChange({
                        ...project,
                        scene_3d: { ...project.scene_3d, fog_color: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* Map properties */}
          <div className="section-block">
            <span className="section-label">Bản đồ hiện tại</span>
            <div className="field">
              <label>Tên bản đồ</label>
              <input
                className="input"
                value={activeMap.name}
                onChange={(e) => updateMap((m) => ({ ...m, name: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Nhạc nền bản đồ (BGM)</label>
              <select
                className="select"
                value={activeMap.bgm_asset_id || ""}
                onChange={(e) => updateMap((m) => ({ ...m, bgm_asset_id: e.target.value || null }))}
              >
                <option value="">(Mặc định)</option>
                {audioAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Spawn X</label>
                <input
                  className="input"
                  type="number"
                  step={0.5}
                  value={activeMap.spawn_x}
                  onChange={(e) => updateMap((m) => ({ ...m, spawn_x: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Spawn Y</label>
                <input
                  className="input"
                  type="number"
                  step={0.5}
                  value={activeMap.spawn_y}
                  onChange={(e) => updateMap((m) => ({ ...m, spawn_y: Number(e.target.value) }))}
                />
              </div>
            </div>
          </div>

          <div className="section-block">
            <span className="section-label">Thực thể trên bản đồ ({activeMap.entities.length})</span>
            {activeMap.entities.map((ent) => (
              <button
                key={ent.id}
                type="button"
                className={`list-item ${ent.id === selectedEntityId ? "selected" : ""}`}
                onClick={() => {
                  setSelectedEntityId(ent.id);
                  setTool("select");
                }}
              >
                <span>{ent.name}</span>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  ({ent.x.toFixed(1)}, {ent.y.toFixed(1)})
                </span>
              </button>
            ))}
          </div>

          {selectedEntity && (
            <div
              className="section-block"
              style={{
                padding: 10,
                borderRadius: 8,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <span className="section-label">Chỉnh thực thể</span>
              <div className="field">
                <label>Tên hiển thị</label>
                <input
                  className="input"
                  value={selectedEntity.name}
                  onChange={(e) =>
                    updateMap((m) => ({
                      ...m,
                      entities: m.entities.map((it) =>
                        it.id === selectedEntity.id ? { ...it, name: e.target.value } : it
                      ),
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Cây hội thoại phân nhánh</label>
                <select
                  className="select"
                  value={selectedEntity.dialogue_tree_id || ""}
                  onChange={(e) =>
                    updateMap((m) => ({
                      ...m,
                      entities: m.entities.map((it) =>
                        it.id === selectedEntity.id
                          ? { ...it, dialogue_tree_id: e.target.value || null }
                          : it
                      ),
                    }))
                  }
                >
                  <option value="">(Dùng lời thoại đơn giản)</option>
                  {(project.dialogues || []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  updateMap((m) => ({
                    ...m,
                    entities: m.entities.filter((it) => it.id !== selectedEntity.id),
                  }));
                  setSelectedEntityId(null);
                }}
              >
                Xóa thực thể này
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function paintRegion(source: number[], width: number, height: number, x: number, y: number,
  value: number, radius: number, fill: boolean) {
  if (x < 0 || y < 0 || x >= width || y >= height || source.length !== width * height) return null;
  const start = y * width + x;
  const target = source[start];
  if ((fill || !radius) && target === value) return null;
  const cells = source.slice();
  if (fill) {
    const pending = [start];
    cells[start] = value;
    const visit = (i: number) => {
      if (cells[i] === target) {
        cells[i] = value;
        pending.push(i);
      }
    };
    while (pending.length) {
      const i = pending.pop()!;
      if (i % width) visit(i-1);
      if (i % width < width-1) visit(i+1);
      if (i >= width) visit(i-width);
      if (i+width < cells.length) visit(i+width);
    }
  } else {
    let changed = false;
    for (let j = Math.max(0,y-radius); j <= Math.min(height-1,y+radius); j++) {
      for (let i = Math.max(0,x-radius); i <= Math.min(width-1,x+radius); i++) {
        if (cells[j*width+i] !== value) changed = true;
        cells[j*width+i] = value;
      }
    }
    if (!changed) return null;
  }
  return cells;
}
