use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreCompanion {
    pub alvo_tipo: String,
    pub alvo_id: i32,
    pub nome: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestorePreview {
    pub alvo_tipo: String,
    pub alvo_id: i32,
    pub nome: String,
    #[serde(default)]
    pub companheiros: Vec<RestoreCompanion>,
}
