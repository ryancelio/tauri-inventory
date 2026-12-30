use serde::{Deserialize, Serialize};

use crate::{ApiResponse, RustApiError};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "lowercase")]
pub enum AtributoTipo {
    Text,
    Number,
    Boolean,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Atributo {
    pub id: i32,
    pub nome: String,
    pub tipo: AtributoTipo,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

/// Linha da tabela `Atributos` no SQLite local.
#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteAtributo {
    pub id: i32,
    pub nome: String,
    pub tipo: String,
    pub created_at: String,
    pub updated_at: String,
    #[sqlx(rename = "deletedAt")]
    pub deleted_at: Option<String>,
}

impl TryFrom<SQLiteAtributo> for Atributo {
    type Error = RustApiError;
    fn try_from(value: SQLiteAtributo) -> Result<Self, Self::Error> {
        let tipo = match value.tipo.as_str() {
            "text" => AtributoTipo::Text,
            "number" => AtributoTipo::Number,
            "boolean" => AtributoTipo::Boolean,
            _ => {
                return Err(RustApiError {
                    code: 500,
                    message: ApiResponse {
                        response: "Erro interno, contate um administrador!".to_string(),
                        code: None,
                        conflito: None,
                    },
                })
            }
        };

        Ok(Self {
            id: value.id,
            nome: value.nome,
            tipo,
            created_at: value.created_at,
            updated_at: value.updated_at,
            deleted_at: value.deleted_at,
        })
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AtributoDBSent {
    id: Option<i32>,
    nome: String,
    tipo: String,
}
