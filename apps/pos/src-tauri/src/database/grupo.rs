use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::grupo::{Grupo, GrupoDBSent};
use crate::offline::database::off_grupos::offline_get_grupos;
use crate::{ApiResponse, AppState, RustApiError};

#[tauri::command]
pub async fn get_grupos(
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<Grupo>, RustApiError> {
    if is_offline(&state) {
        return offline_get_grupos(&state, &app).await;
    }
    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/grupos"))
        .bearer_auth(ctx.token);
    request_json(request, "get_grupos", &state, &app, ctx.session_generation).await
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
    request_json(
        request,
        "create_grupo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "update_grupo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "delete_grupo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
