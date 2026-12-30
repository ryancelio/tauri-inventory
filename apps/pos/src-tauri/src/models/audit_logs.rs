use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{models::usuarios::LoggedUser, ApiResponse, RustApiError};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AuditLogTargetType {
    Mercadoria,
    Fabricante,
    Categoria,
    Grupo,
    Usuario,
    Atributo,
    Loja,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AuditLogAction {
    Create,
    Update,
    Delete,
    Restore,
    Login,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AuditLogLevel {
    Normal,
    Aviso,
    Critico,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLog {
    pub id: i32,
    #[serde(rename = "Usuario", alias = "usuario", default)]
    pub usuario: Option<LoggedUser>,
    pub alvo_tipo: AuditLogTargetType,
    pub alvo_id: Option<i32>,
    pub acao: AuditLogAction,
    pub nivel: AuditLogLevel,
    pub dados: Option<serde_json::Value>,
    pub data: String,
    pub ip: Option<String>,
}

/// Linha da tabela `AuditLogs` no SQLite local.
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteAuditLog {
    pub id: i32,
    pub usuario_id: Option<i32>,
    // Campos do tipo enum são armazenados como TEXT no SQLite e convertidos
    // depois, pois os enums de `audit_logs` não implementam `Type`/`Decode`.
    pub alvo_tipo: String,
    pub alvo_id: Option<i32>,
    pub acao: String,
    pub nivel: String,
    // `dados` é um JSON serializado em coluna TEXT.
    pub dados: Option<String>,
    pub data: String,
    pub ip: Option<String>,
}

impl SQLiteAuditLog {
    pub fn into_audit_log(
        self,
        usuarios: &HashMap<i32, LoggedUser>,
    ) -> Result<AuditLog, RustApiError> {
        Ok(AuditLog {
            id: self.id,
            usuario: self.usuario_id.and_then(|id| usuarios.get(&id)).cloned(),
            alvo_tipo: parse_enum_value(&self.alvo_tipo, "alvoTipo")?,
            alvo_id: self.alvo_id,
            acao: parse_enum_value(&self.acao, "acao")?,
            nivel: parse_enum_value(&self.nivel, "nivel")?,
            dados: self
                .dados
                .as_deref()
                .and_then(|d| serde_json::from_str(d).ok()),
            data: self.data,
            ip: self.ip,
        })
    }
}

/// Converte a string TEXT do SQLite de volta para o enum do domínio.
/// Os enums de `audit_logs` são `#[serde(rename_all = "SCREAMING_SNAKE_CASE")]`,
/// então basta desserializar a própria string.
fn parse_enum_value<T>(value: &str, coluna: &str) -> Result<T, RustApiError>
where
    T: serde::de::DeserializeOwned,
{
    serde_json::from_value(serde_json::Value::String(value.to_string())).map_err(|_| RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Valor inválido para a coluna {coluna} no banco de dados local"),
            code: None,
            conflito: None,
        },
    })
}
