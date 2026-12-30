use serde::{Deserialize, Serialize};

use crate::models::grupo::GrupoDB;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Categoria {
    pub id: i32,
    pub nome: String,
    pub grupo: GrupoDB,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

/*
    #[serde(skip_serializing_if = "Option::is_none")]
    None = undefined
    Some(None) = null
    Some(val) = val
*/
#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CategoriaDBSent {
    #[serde(skip_serializing_if = "Option::is_none")]
    id: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    nome: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    grupo_id: Option<Option<i32>>,
}

/// Linha da tabela `Categorias` no SQLite local.
#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteCategoria {
    pub id: i32,
    pub nome: String,
    pub grupo_id: i32,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(rename = "deletedAt")]
    pub deleted_at: Option<String>,
}

impl SQLiteCategoria {
    pub fn into_categoria(self, grupo: GrupoDB) -> Categoria {
        Categoria {
            id: self.id,
            nome: self.nome,
            grupo,
            created_at: self.created_at,
            updated_at: self.updated_at,
            deleted_at: self.deleted_at,
        }
    }
}
