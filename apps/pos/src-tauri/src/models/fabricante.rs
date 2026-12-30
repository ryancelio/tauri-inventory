use serde::{Deserialize, Serialize};

use crate::models::mercadoria::MercReportFabricante;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Fabricante {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}
impl From<Fabricante> for MercReportFabricante {
    fn from(value: Fabricante) -> Self {
        MercReportFabricante {
            id: value.id,
            nome: value.nome,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FabricantePayload {
    pub nome: String,
}

#[derive(Serialize, Deserialize)]
pub struct FabricanteDB {
    pub id: i32,
    pub nome: String,
}

/// Linha da tabela `Fabricantes` no SQLite local.
#[derive(Debug, serde::Deserialize, serde::Serialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteFabricante {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(rename = "deletedAt")]
    pub deleted_at: Option<String>,
}

impl From<SQLiteFabricante> for Fabricante {
    fn from(value: SQLiteFabricante) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            created_at: value.created_at,
            updated_at: value.updated_at,
            deleted_at: value.deleted_at,
        }
    }
}
