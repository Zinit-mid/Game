use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ItemKind {
    #[default]
    Consumable,
    Weapon,
    Armor,
    QuestItem,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ItemDef {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub kind: ItemKind,
    #[serde(default)]
    pub hp_restore: i32,
    #[serde(default)]
    pub mp_restore: i32,
    #[serde(default)]
    pub attack_bonus: i32,
    #[serde(default)]
    pub defense_bonus: i32,
    #[serde(default)]
    pub price: i32,
    pub color: String,
    #[serde(default)]
    pub icon_asset_id: Option<String>,
    pub description: String,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QuestObjectiveKind {
    #[default]
    KillActor,
    TalkToActor,
    CollectItem,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct QuestDef {
    pub id: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub giver_actor_id: Option<String>,
    #[serde(default)]
    pub objective_kind: QuestObjectiveKind,
    /// Target `actor_id` or `item_id` depending on `objective_kind`.
    pub target_id: String,
    pub target_count: u32,
    pub reward_exp: i32,
    #[serde(default)]
    pub reward_item_id: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DialogueChoice {
    pub label: String,
    #[serde(default)]
    pub next_node_id: Option<String>,
    #[serde(default)]
    pub grant_quest_id: Option<String>,
    #[serde(default)]
    pub give_item_id: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DialogueNode {
    pub id: String,
    pub speaker: String,
    pub text: String,
    #[serde(default)]
    pub choices: Vec<DialogueChoice>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DialogueTree {
    pub id: String,
    pub name: String,
    pub start_node_id: String,
    pub nodes: Vec<DialogueNode>,
}
