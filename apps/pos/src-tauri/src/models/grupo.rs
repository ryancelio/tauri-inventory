use serde::{Deserialize, Serialize};

use crate::models::categoria::SQLiteCategoria;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CategoriaResumo {
    pub id: i32,
    pub nome: String,
    pub updated_at: String,
    pub created_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}
impl From<SQLiteCategoria> for CategoriaResumo {
    fn from(value: SQLiteCategoria) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            created_at: value.created_at,
            updated_at: value.updated_at,
            deleted_at: value.deleted_at,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Grupo {
    pub id: i32,
    pub nome: String,
    pub categorias: Vec<CategoriaResumo>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GrupoDB {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GrupoDBSent {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Option<i32>>,
    pub nome: String,
}

/// Linha da tabela `Grupos` no SQLite local.
#[derive(Serialize, Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteGrupo {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(rename = "deletedAt")]
    pub deleted_at: Option<String>,
}

impl From<SQLiteGrupo> for GrupoDB {
    fn from(value: SQLiteGrupo) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            created_at: value.created_at,
            updated_at: value.updated_at,
            deleted_at: value.deleted_at,
        }
    }
}

impl SQLiteGrupo {
    pub fn into_grupo(self, categorias: Vec<CategoriaResumo>) -> Grupo {
        Grupo {
            id: self.id,
            nome: self.nome,
            categorias,
            created_at: self.created_at,
            updated_at: self.updated_at,
            deleted_at: self.deleted_at,
        }
    }
}
