use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::fabricante::{Fabricante, FabricanteDB, FabricantePayload};
use crate::offline::database::off_fabricantes::offline_get_fabricantes;
use crate::{ApiResponse, AppState, RustApiError};

#[tauri::command]
pub async fn get_fabricantes(
    state: State<'_, AppState>,
    app: AppHandle,
    get_deleted: Option<bool>,
) -> Result<Vec<Fabricante>, RustApiError> {
    if is_offline(&state) {
        return offline_get_fabricantes(&state, &app, get_deleted).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let mut url = ctx.url("/fabricantes");
    if let Some(get_deleted) = get_deleted {
        url = format!("{url}?all={get_deleted}");
    }

    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_fabricantes",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_fabricante_mercadoria_count(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<i32, RustApiError> {
    if is_offline(&state) {
        return Ok(0);
        // return offline_get_fabricantes(&state).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/fabricantes/{id}/mercadorias/count")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_fabricante_mercadoria_count",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn criar_fabricante(
    state: State<'_, AppState>,
    fabricante: FabricantePayload,
    app: AppHandle,
) -> Result<Fabricante, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/fabricantes"))
        .bearer_auth(ctx.token)
        .json(&fabricante);
    request_json(
        request,
        "criar_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn editar_fabricante(
    id: i32,
    fabricante: FabricanteDB,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/fabricantes/{id}")))
        .bearer_auth(ctx.token)
        .json(&fabricante);
    request_json(
        request,
        "editar_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn deletar_fabricante(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/fabricantes/{id}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "deletar_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn reassign_fabricante(
    old_fab_id: i32,
    new_fab_id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/fabricantes/{old_fab_id}/reassign/{new_fab_id}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "reassign_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn cascade_delete_fab(
    fab_id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/fabricantes/{fab_id}/cascade")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "cascade_delete_fab",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn restore_fabricante(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url(&format!("/fabricantes/{id}/restore")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "restore_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
