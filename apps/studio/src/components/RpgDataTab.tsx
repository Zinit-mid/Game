import { useState } from "react";
import type {
  DialogueNode,
  DialogueTree,
  GameProject,
  ItemDef,
  ItemKind,
  QuestDef,
  SkillDef,
  SkillKind,
} from "../types/game";

type RpgSubTab = "skills" | "items" | "dialogues" | "quests";

interface RpgDataTabProps {
  project: GameProject;
  onChange: (project: GameProject) => void;
}

const SKILL_KIND_LABELS: Record<SkillKind, string> = {
  melee: "Cận chiến",
  projectile: "Phóng tầm xa",
  area: "Diện rộng (AoE)",
  heal: "Hồi phục",
};

const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  consumable: "Tiêu hao (Đan dược)",
  weapon: "Vũ khí",
  armor: "Trang bị",
  quest_item: "Vật phẩm nhiệm vụ",
};

export function RpgDataTab({ project, onChange }: RpgDataTabProps) {
  const [subTab, setSubTab] = useState<RpgSubTab>("dialogues");
  const [selectedSkillId, setSelectedSkillId] = useState(project.skills[0]?.id || "");
  const [selectedItemId, setSelectedItemId] = useState(project.items[0]?.id || "");
  const [selectedDialogueId, setSelectedDialogueId] = useState(project.dialogues[0]?.id || "");
  const [selectedNodeId, setSelectedNodeId] = useState(
    project.dialogues[0]?.nodes[0]?.id || ""
  );
  const [selectedQuestId, setSelectedQuestId] = useState(project.quests[0]?.id || "");

  const audioAssets = project.assets.filter((a) => a.kind === "audio");

  const activeSkill = project.skills.find((s) => s.id === selectedSkillId) || project.skills[0];
  const activeItem = project.items.find((i) => i.id === selectedItemId) || project.items[0];
  const activeDialogue =
    project.dialogues.find((d) => d.id === selectedDialogueId) || project.dialogues[0];
  const activeNode =
    activeDialogue?.nodes.find((n) => n.id === selectedNodeId) || activeDialogue?.nodes[0];
  const activeQuest = project.quests.find((q) => q.id === selectedQuestId) || project.quests[0];

  const updateSkill = (fn: (s: SkillDef) => SkillDef) => {
    if (!activeSkill) return;
    onChange({
      ...project,
      skills: project.skills.map((s) => (s.id === activeSkill.id ? fn(s) : s)),
    });
  };

  const updateItem = (fn: (i: ItemDef) => ItemDef) => {
    if (!activeItem) return;
    onChange({
      ...project,
      items: project.items.map((i) => (i.id === activeItem.id ? fn(i) : i)),
    });
  };

  const updateDialogue = (fn: (d: DialogueTree) => DialogueTree) => {
    if (!activeDialogue) return;
    onChange({
      ...project,
      dialogues: project.dialogues.map((d) => (d.id === activeDialogue.id ? fn(d) : d)),
    });
  };

  const updateActiveNode = (fn: (n: DialogueNode) => DialogueNode) => {
    if (!activeNode) return;
    updateDialogue((d) => ({
      ...d,
      nodes: d.nodes.map((n) => (n.id === activeNode.id ? fn(n) : n)),
    }));
  };

  const updateQuest = (fn: (q: QuestDef) => QuestDef) => {
    if (!activeQuest) return;
    onChange({
      ...project,
      quests: project.quests.map((q) => (q.id === activeQuest.id ? fn(q) : q)),
    });
  };

  const addSkill = () => {
    const s: SkillDef = {
      id: `skill_${Date.now()}`,
      name: "Chiêu thức mới",
      kind: "projectile",
      mp_cost: 15,
      damage_multiplier: 1.6,
      range: 3.0,
      cooldown: 2.0,
      color: "#5bd6c5",
      effect_asset_id: null,
      sound_asset_id: null,
      description: "Mô tả chiêu thức mới.",
    };
    onChange({ ...project, skills: [...project.skills, s] });
    setSelectedSkillId(s.id);
  };

  const addItem = () => {
    const item: ItemDef = {
      id: `item_${Date.now()}`,
      name: "Vật phẩm mới",
      kind: "consumable",
      hp_restore: 50,
      mp_restore: 0,
      attack_bonus: 0,
      defense_bonus: 0,
      price: 40,
      color: "#d9a441",
      icon_asset_id: null,
      description: "Mô tả công dụng vật phẩm.",
    };
    onChange({ ...project, items: [...project.items, item] });
    setSelectedItemId(item.id);
  };

  const addDialogueTree = () => {
    const firstNodeId = `node_${Date.now()}`;
    const tree: DialogueTree = {
      id: `dlg_${Date.now()}`,
      name: "Cây hội thoại mới",
      start_node_id: firstNodeId,
      nodes: [
        {
          id: firstNodeId,
          speaker: "NPC",
          text: "Xin chào đạo hữu! Ngươi có việc gì cần hỏi?",
          choices: [
            { label: "Tạm biệt", next_node_id: null, grant_quest_id: null, give_item_id: null },
          ],
        },
      ],
    };
    onChange({ ...project, dialogues: [...project.dialogues, tree] });
    setSelectedDialogueId(tree.id);
    setSelectedNodeId(firstNodeId);
  };

  const addDialogueNode = () => {
    if (!activeDialogue) return;
    const node: DialogueNode = {
      id: `node_${Date.now()}`,
      speaker: activeNode?.speaker || "NPC",
      text: "Lời thoại tiếp theo...",
      choices: [
        { label: "Kết thúc hội thoại", next_node_id: null, grant_quest_id: null, give_item_id: null },
      ],
    };
    updateDialogue((d) => ({ ...d, nodes: [...d.nodes, node] }));
    setSelectedNodeId(node.id);
  };

  const addQuest = () => {
    const q: QuestDef = {
      id: `quest_${Date.now()}`,
      title: "Nhiệm vụ mới",
      description: "Tiêu diệt yêu thú đe dọa dân làng.",
      giver_actor_id: project.actors.find((a) => a.role === "npc")?.id ?? null,
      objective_kind: "kill_actor",
      target_id: project.actors.find((a) => a.role === "monster")?.id || "actor_wolf",
      target_count: 3,
      reward_exp: 100,
      reward_item_id: project.items[0]?.id ?? null,
    };
    onChange({ ...project, quests: [...project.quests, q] });
    setSelectedQuestId(q.id);
  };

  return (
    <div className="workspace-two">
      {/* Left Navigation + Entity List */}
      <aside className="panel">
        <div className="panel-header">
          <span className="panel-title">Dữ liệu RPG</span>
          <button
            id="btn-add-rpg-entry"
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              if (subTab === "skills") addSkill();
              else if (subTab === "items") addItem();
              else if (subTab === "dialogues") addDialogueTree();
              else addQuest();
            }}
          >
            + Thêm mới
          </button>
        </div>

        <div style={{ padding: "10px 12px 0" }}>
          <div className="segmented" style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr" }}>
            <button id="subtab-dialogues" type="button" className={subTab === "dialogues" ? "active" : ""} onClick={() => setSubTab("dialogues")}>
              Hội thoại ({project.dialogues.length})
            </button>
            <button id="subtab-quests" type="button" className={subTab === "quests" ? "active" : ""} onClick={() => setSubTab("quests")}>
              Nhiệm vụ ({project.quests.length})
            </button>
            <button id="subtab-skills" type="button" className={subTab === "skills" ? "active" : ""} onClick={() => setSubTab("skills")}>
              Kỹ năng ({project.skills.length})
            </button>
            <button id="subtab-items" type="button" className={subTab === "items" ? "active" : ""} onClick={() => setSubTab("items")}>
              Vật phẩm ({project.items.length})
            </button>
          </div>
        </div>

        <div className="panel-scroll">
          {subTab === "skills" &&
            project.skills.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`list-item ${s.id === activeSkill?.id ? "selected" : ""}`}
                onClick={() => setSelectedSkillId(s.id)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="swatch" style={{ background: s.color }} />
                  <span style={{ fontWeight: 600 }}>{s.name}</span>
                </div>
                <span className="badge">{SKILL_KIND_LABELS[s.kind]}</span>
              </button>
            ))}

          {subTab === "items" &&
            project.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`list-item ${item.id === activeItem?.id ? "selected" : ""}`}
                onClick={() => setSelectedItemId(item.id)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="swatch" style={{ background: item.color }} />
                  <span style={{ fontWeight: 600 }}>{item.name}</span>
                </div>
                <span className="badge">{item.kind === "weapon" ? `+${item.attack_bonus} ATK` : `${item.price} xu`}</span>
              </button>
            ))}

          {subTab === "dialogues" &&
            project.dialogues.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`list-item ${d.id === activeDialogue?.id ? "selected" : ""}`}
                onClick={() => {
                  setSelectedDialogueId(d.id);
                  setSelectedNodeId(d.nodes[0]?.id || "");
                }}
              >
                <span style={{ fontWeight: 600 }}>{d.name}</span>
                <span className="badge badge-jade">{d.nodes.length} nhánh</span>
              </button>
            ))}

          {subTab === "quests" &&
            project.quests.map((q) => (
              <button
                key={q.id}
                type="button"
                className={`list-item ${q.id === activeQuest?.id ? "selected" : ""}`}
                onClick={() => setSelectedQuestId(q.id)}
              >
                <span style={{ fontWeight: 600 }}>{q.title}</span>
                <span className="badge badge-gold">+{q.reward_exp} EXP</span>
              </button>
            ))}
        </div>
      </aside>

      {/* Right Detail Editor */}
      <section className="stage" style={{ overflowY: "auto", padding: 18 }}>
        {/* SKILLS EDITOR */}
        {subTab === "skills" && activeSkill && (
          <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 16 }}>Chỉnh sửa Kỹ năng — {activeSkill.name}</h2>
              {project.skills.length > 1 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    onChange({ ...project, skills: project.skills.filter((s) => s.id !== activeSkill.id) })
                  }
                >
                  Xóa kỹ năng
                </button>
              )}
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tên chiêu thức</label>
                <input
                  className="input"
                  value={activeSkill.name}
                  onChange={(e) => updateSkill((s) => ({ ...s, name: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Loại kỹ năng</label>
                <select
                  className="select"
                  value={activeSkill.kind}
                  onChange={(e) => updateSkill((s) => ({ ...s, kind: e.target.value as SkillKind }))}
                >
                  <option value="melee">Cận chiến</option>
                  <option value="projectile">Phóng tầm xa</option>
                  <option value="area">Diện rộng (AoE)</option>
                  <option value="heal">Hồi phục</option>
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tiêu hao MP</label>
                <input
                  className="input"
                  type="number"
                  value={activeSkill.mp_cost}
                  onChange={(e) => updateSkill((s) => ({ ...s, mp_cost: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Hệ số sát thương / hồi máu</label>
                <input
                  className="input"
                  type="number"
                  step={0.1}
                  value={activeSkill.damage_multiplier}
                  onChange={(e) => updateSkill((s) => ({ ...s, damage_multiplier: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tầm thi triển (ô)</label>
                <input
                  className="input"
                  type="number"
                  step={0.2}
                  value={activeSkill.range}
                  onChange={(e) => updateSkill((s) => ({ ...s, range: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Hồi chiêu (giây)</label>
                <input
                  className="input"
                  type="number"
                  step={0.1}
                  value={activeSkill.cooldown}
                  onChange={(e) => updateSkill((s) => ({ ...s, cooldown: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Màu hiệu ứng</label>
                <input
                  className="input"
                  type="color"
                  style={{ height: 34, padding: 3 }}
                  value={activeSkill.color}
                  onChange={(e) => updateSkill((s) => ({ ...s, color: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Âm thanh hiệu ứng (từ Kho tài nguyên)</label>
                <select
                  className="select"
                  value={activeSkill.sound_asset_id || ""}
                  onChange={(e) => updateSkill((s) => ({ ...s, sound_asset_id: e.target.value || null }))}
                >
                  <option value="">(Âm thanh mặc định)</option>
                  {audioAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label>Mô tả kỹ năng</label>
              <textarea
                className="textarea"
                value={activeSkill.description}
                onChange={(e) => updateSkill((s) => ({ ...s, description: e.target.value }))}
              />
            </div>
          </div>
        )}

        {/* ITEMS EDITOR */}
        {subTab === "items" && activeItem && (
          <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 16 }}>Chỉnh sửa Vật phẩm — {activeItem.name}</h2>
              {project.items.length > 1 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    onChange({ ...project, items: project.items.filter((i) => i.id !== activeItem.id) })
                  }
                >
                  Xóa vật phẩm
                </button>
              )}
            </div>

            <div className="field-row">
              <div className="field">
                <label>Tên vật phẩm</label>
                <input
                  className="input"
                  value={activeItem.name}
                  onChange={(e) => updateItem((i) => ({ ...i, name: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Phân loại</label>
                <select
                  className="select"
                  value={activeItem.kind}
                  onChange={(e) => updateItem((i) => ({ ...i, kind: e.target.value as ItemKind }))}
                >
                  {Object.entries(ITEM_KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Hồi HP</label>
                <input
                  className="input"
                  type="number"
                  value={activeItem.hp_restore}
                  onChange={(e) => updateItem((i) => ({ ...i, hp_restore: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Hồi MP</label>
                <input
                  className="input"
                  type="number"
                  value={activeItem.mp_restore}
                  onChange={(e) => updateItem((i) => ({ ...i, mp_restore: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Cộng Tấn công (+ATK)</label>
                <input
                  className="input"
                  type="number"
                  value={activeItem.attack_bonus}
                  onChange={(e) => updateItem((i) => ({ ...i, attack_bonus: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Cộng Phòng thủ (+DEF)</label>
                <input
                  className="input"
                  type="number"
                  value={activeItem.defense_bonus}
                  onChange={(e) => updateItem((i) => ({ ...i, defense_bonus: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="field">
              <label>Mô tả vật phẩm</label>
              <textarea
                className="textarea"
                value={activeItem.description}
                onChange={(e) => updateItem((i) => ({ ...i, description: e.target.value }))}
              />
            </div>
          </div>
        )}

        {/* BRANCHING DIALOGUE TREE EDITOR */}
        {subTab === "dialogues" && activeDialogue && (
          <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16, alignItems: "start" }}>
            <div
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div className="field">
                <label>Tên cây hội thoại</label>
                <input
                  className="input"
                  value={activeDialogue.name}
                  onChange={(e) => updateDialogue((d) => ({ ...d, name: e.target.value }))}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="section-label">Các nút lời thoại ({activeDialogue.nodes.length})</span>
                <button type="button" className="btn btn-sm" onClick={addDialogueNode}>
                  + Nút
                </button>
              </div>
              {activeDialogue.nodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  className={`list-item ${node.id === activeNode?.id ? "selected" : ""}`}
                  style={{ flexDirection: "column", alignItems: "flex-start" }}
                  onClick={() => setSelectedNodeId(node.id)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                    <strong style={{ fontSize: 12 }}>{node.speaker}</strong>
                    {node.id === activeDialogue.start_node_id && (
                      <span className="badge badge-jade">Bắt đầu</span>
                    )}
                  </div>
                  <span
                    style={{
                      fontSize: 11.5,
                      color: "var(--text-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "100%",
                    }}
                  >
                    {node.text}
                  </span>
                </button>
              ))}
            </div>

            {activeNode && (
              <div
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 10,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h2 style={{ fontSize: 15 }}>Chỉnh nút lời thoại ({activeNode.id})</h2>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateDialogue((d) => ({ ...d, start_node_id: activeNode.id }))}
                  >
                    Đặt làm câu mở đầu
                  </button>
                </div>

                <div className="field">
                  <label>Người nói</label>
                  <input
                    className="input"
                    value={activeNode.speaker}
                    onChange={(e) => updateActiveNode((n) => ({ ...n, speaker: e.target.value }))}
                  />
                </div>

                <div className="field">
                  <label>Nội dung câu thoại</label>
                  <textarea
                    className="textarea"
                    value={activeNode.text}
                    onChange={(e) => updateActiveNode((n) => ({ ...n, text: e.target.value }))}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="section-label">Lựa chọn trả lời rẽ nhánh ({activeNode.choices.length})</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      updateActiveNode((n) => ({
                        ...n,
                        choices: [
                          ...n.choices,
                          { label: "Lựa chọn mới", next_node_id: null, grant_quest_id: null, give_item_id: null },
                        ],
                      }))
                    }
                  >
                    + Thêm lựa chọn
                  </button>
                </div>

                {activeNode.choices.map((choice, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: 8,
                      padding: 10,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        className="input"
                        value={choice.label}
                        placeholder="Nội dung nút lựa chọn..."
                        onChange={(e) =>
                          updateActiveNode((n) => ({
                            ...n,
                            choices: n.choices.map((c, i) =>
                              i === idx ? { ...c, label: e.target.value } : c
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() =>
                          updateActiveNode((n) => ({
                            ...n,
                            choices: n.choices.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        Xóa
                      </button>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                      <div className="field">
                        <label>Chuyển sang nút</label>
                        <select
                          className="select"
                          value={choice.next_node_id || ""}
                          onChange={(e) =>
                            updateActiveNode((n) => ({
                              ...n,
                              choices: n.choices.map((c, i) =>
                                i === idx ? { ...c, next_node_id: e.target.value || null } : c
                              ),
                            }))
                          }
                        >
                          <option value="">(Đóng hội thoại)</option>
                          {activeDialogue.nodes.map((nd) => (
                            <option key={nd.id} value={nd.id}>
                              {nd.id} — {nd.text.slice(0, 22)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label>Giao nhiệm vụ</label>
                        <select
                          className="select"
                          value={choice.grant_quest_id || ""}
                          onChange={(e) =>
                            updateActiveNode((n) => ({
                              ...n,
                              choices: n.choices.map((c, i) =>
                                i === idx ? { ...c, grant_quest_id: e.target.value || null } : c
                              ),
                            }))
                          }
                        >
                          <option value="">(Không)</option>
                          {project.quests.map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label>Tặng vật phẩm</label>
                        <select
                          className="select"
                          value={choice.give_item_id || ""}
                          onChange={(e) =>
                            updateActiveNode((n) => ({
                              ...n,
                              choices: n.choices.map((c, i) =>
                                i === idx ? { ...c, give_item_id: e.target.value || null } : c
                              ),
                            }))
                          }
                        >
                          <option value="">(Không)</option>
                          {project.items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* QUESTS EDITOR */}
        {subTab === "quests" && activeQuest && (
          <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 16 }}>Chỉnh sửa Nhiệm vụ — {activeQuest.title}</h2>
              {project.quests.length > 1 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    onChange({ ...project, quests: project.quests.filter((q) => q.id !== activeQuest.id) })
                  }
                >
                  Xóa nhiệm vụ
                </button>
              )}
            </div>

            <div className="field">
              <label>Tiêu đề nhiệm vụ</label>
              <input
                className="input"
                value={activeQuest.title}
                onChange={(e) => updateQuest((q) => ({ ...q, title: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Mô tả nhiệm vụ</label>
              <textarea
                className="textarea"
                value={activeQuest.description}
                onChange={(e) => updateQuest((q) => ({ ...q, description: e.target.value }))}
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label>Mục tiêu tiêu diệt (Quái / Boss)</label>
                <select
                  className="select"
                  value={activeQuest.target_id}
                  onChange={(e) => updateQuest((q) => ({ ...q, target_id: e.target.value }))}
                >
                  {project.actors
                    .filter((a) => a.role === "monster" || a.role === "boss")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.role.toUpperCase()})
                      </option>
                    ))}
                </select>
              </div>
              <div className="field">
                <label>Số lượng cần hạ gục</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={activeQuest.target_count}
                  onChange={(e) => updateQuest((q) => ({ ...q, target_count: Math.max(1, Number(e.target.value)) }))}
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label>Thưởng EXP</label>
                <input
                  className="input"
                  type="number"
                  value={activeQuest.reward_exp}
                  onChange={(e) => updateQuest((q) => ({ ...q, reward_exp: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label>Thưởng vật phẩm</label>
                <select
                  className="select"
                  value={activeQuest.reward_item_id || ""}
                  onChange={(e) => updateQuest((q) => ({ ...q, reward_item_id: e.target.value || null }))}
                >
                  <option value="">(Không thưởng vật phẩm)</option>
                  {project.items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
