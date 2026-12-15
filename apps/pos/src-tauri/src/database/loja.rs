use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::{
    database::{is_offline, request_json, require_online, ApiCtx},
    offline::database::off_lojas::offline_get_lojas,
    AppState, RustApiError,
};

#[derive(Debug, Serialize, Deserialize, Clone, Default, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
#[sqlx(rename_all = "camelCase")]
pub struct Loja {
    pub id: i32,
    pub nome: String,
    #[serde(rename = "CNPJ")]
    #[sqlx(rename = "CNPJ")]
    pub cnpj: String,
    pub created_at: String,
    pub updated_at: String,
}

#[tauri::command]
pub async fn get_lojas(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Loja>, RustApiError> {
    if is_offline(&state) {
        return offline_get_lojas(&state).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/lojas"))
        .bearer_auth(ctx.token);
    request_json(request, "get_lojas", &state, &app).await
}

#[derive(Serialize, Deserialize, Clone)]
pub struct LojaEstoqueTotal {
    pub count: i32,
}

#[tauri::command]
pub async fn get_loja_estoque_total(
    loja_id: i32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<LojaEstoqueTotal, RustApiError> {
    if is_offline(&state) {
        return Ok(LojaEstoqueTotal { count: 0 });
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/lojas/{loja_id}/estoque")))
        .bearer_auth(ctx.token);
    request_json(request, "get_loja_estoque_total", &state, &app).await
}

#[derive(Serialize, Deserialize)]
pub struct CreateLojaPayload {
    pub nome: String,
    #[serde(rename = "CNPJ")]
    pub cnpj: String,
}

#[tauri::command]
pub async fn create_loja(
    create_loja_payload: CreateLojaPayload,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Loja, RustApiError> {
    require_online(&state)?;

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/lojas/"))
        .bearer_auth(ctx.token)
        .json(&create_loja_payload);
    request_json(request, "create_loja", &state, &app).await
}

#[tauri::command]
pub async fn edit_loja(
    edit_loja_payload: CreateLojaPayload,
    loja_id: i32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Loja, RustApiError> {
    require_online(&state)?;

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/lojas/{loja_id}")))
        .bearer_auth(ctx.token)
        .json(&edit_loja_payload);
    request_json(request, "edit_loja", &state, &app).await
}

#[tauri::command]
pub async fn delete_loja(
    loja_id: i32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Loja, RustApiError> {
    require_online(&state)?;

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/lojas/{loja_id}")))
        .bearer_auth(ctx.token);
    request_json(request, "delete_loja", &state, &app).await
}
