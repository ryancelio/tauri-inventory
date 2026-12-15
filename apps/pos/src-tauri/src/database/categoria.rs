use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::database::grupo::GrupoDB;
use crate::database::{is_offline, request_json, ApiCtx};
use crate::offline::database::off_categorias::offline_get_categorias;
use crate::{ApiResponse, AppState, RustApiError};

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Categoria {
    pub id: i32,
    pub nome: String,
    pub grupo: GrupoDB,
    pub created_at: String,
    pub updated_at: String,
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

#[tauri::command]
pub async fn create_categoria(
    categoria: CategoriaDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/categorias"))
        .json(&categoria)
        .bearer_auth(ctx.token);
    request_json(request, "create_categoria", &state, &app).await
}

#[tauri::command]
pub async fn get_categorias(
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<Categoria>, RustApiError> {
    if is_offline(&state) {
        return offline_get_categorias(&state).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/categorias"))
        .bearer_auth(ctx.token);
    request_json(request, "get_categorias", &state, &app).await
}

#[tauri::command]
pub async fn update_categoria(
    id: i32,
    categoria: CategoriaDBSent,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/categorias/{id}")))
        .json(&categoria)
        .bearer_auth(ctx.token);
    request_json(request, "update_categoria", &state, &app).await
}

#[tauri::command]
pub async fn delete_categoria(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/categorias/{id}")))
        .bearer_auth(ctx.token);
    request_json(request, "delete_categoria", &state, &app).await
}

#[tauri::command]
pub async fn reassign_categoria(
    state: State<'_, AppState>,
    app: AppHandle,
    old_cat_id: i32,
    new_cat_id: i32,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/categorias/{old_cat_id}/reassign/{new_cat_id}")))
        .bearer_auth(ctx.token);
    request_json(request, "reassign_categoria", &state, &app).await
}

#[tauri::command]
pub async fn get_categoria_merc_count(
    cat_id: i32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<i32, RustApiError> {
    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/categorias/{cat_id}/mercadorias/count")))
        .bearer_auth(ctx.token);
    request_json(request, "get_categoria_merc_count", &state, &app).await
}
