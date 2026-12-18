use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Loja {
    pub id: i32,
    pub nome: String,
    #[serde(rename = "CNPJ")]
    pub cnpj: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct LojaEstoqueTotal {
    pub count: i32,
}

#[derive(Serialize, Deserialize)]
pub struct CreateLojaPayload {
    pub nome: String,
    #[serde(rename = "CNPJ")]
    pub cnpj: String,
}

/// Linha da tabela `Lojas` no SQLite local.
#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteLoja {
    pub id: i32,
    pub nome: String,
    #[sqlx(rename = "CNPJ")]
    pub cnpj: String,
    pub created_at: String,
    pub updated_at: String,
}

impl From<SQLiteLoja> for Loja {
    fn from(value: SQLiteLoja) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            cnpj: value.cnpj,
            created_at: value.created_at,
            updated_at: value.updated_at,
        }
    }
}
