use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::offline::database::off_atributos::{offline_get_atributos, SQLiteAtributo};
use crate::{ApiResponse, AppState, RustApiError};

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

#[tauri::command]
pub async fn get_atributos(
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<Atributo>, RustApiError> {
    if is_offline(&state) {
        return offline_get_atributos(&state).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/atributos"))
        .bearer_auth(ctx.token);
    request_json(request, "get_atributos", &state, &app).await
}

#[tauri::command]
pub async fn create_atributo(
    atributo: AtributoDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/atributos"))
        .json(&atributo)
        .bearer_auth(ctx.token);
    request_json(request, "create_atributo", &state, &app).await
}

#[tauri::command]
pub async fn update_atributo(
    id: i32,
    atributo: AtributoDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/atributos/{id}")))
        .json(&atributo)
        .bearer_auth(ctx.token);
    request_json(request, "update_atributo", &state, &app).await
}

#[tauri::command]
pub async fn delete_atributo(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/atributos/{id}")))
        .bearer_auth(ctx.token);
    request_json(request, "delete_atributo", &state, &app).await
}
