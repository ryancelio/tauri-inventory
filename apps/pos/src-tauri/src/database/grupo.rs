use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::offline::database::off_categorias::SQLiteCategoria;
use crate::offline::database::off_grupos::{offline_get_grupos, SQLiteGrupo};
use crate::{ApiResponse, AppState, RustApiError};

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CategoriaResumo {
    pub id: i32,
    pub nome: String,
    pub updated_at: String,
    pub created_at: String,
}
impl From<SQLiteCategoria> for CategoriaResumo {
    fn from(value: SQLiteCategoria) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            created_at: value.created_at,
            updated_at: value.updated_at,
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
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GrupoDB {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
}
impl From<SQLiteGrupo> for GrupoDB {
    fn from(value: SQLiteGrupo) -> Self {
        Self {
            id: value.id,
            nome: value.nome,
            created_at: value.created_at,
            updated_at: value.updated_at,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct GrupoDBSent {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Option<i32>>,
    pub nome: String,
}

#[tauri::command]
pub async fn get_grupos(
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<Grupo>, RustApiError> {
    if is_offline(&state) {
        return offline_get_grupos(&state).await;
    }
    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/grupos"))
        .bearer_auth(ctx.token);
    request_json(request, "get_grupos", &state, &app).await
}

#[tauri::command]
pub async fn create_grupo(
    grupo: GrupoDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/grupos"))
        .bearer_auth(ctx.token)
        .json(&grupo);
    request_json(request, "create_grupo", &state, &app).await
}

#[tauri::command]
pub async fn update_grupo(
    id: i32,
    grupo: GrupoDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/grupos/{id}")))
        .bearer_auth(ctx.token)
        .json(&grupo);
    request_json(request, "update_grupo", &state, &app).await
}

#[tauri::command]
pub async fn delete_grupo(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/grupos/{id}")))
        .bearer_auth(ctx.token);
    request_json(request, "delete_grupo", &state, &app).await
}
