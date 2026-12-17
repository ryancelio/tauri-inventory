use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::atributo::{Atributo, AtributoDBSent};
use crate::offline::database::off_atributos::offline_get_atributos;
use crate::{ApiResponse, AppState, RustApiError};

#[tauri::command]
pub async fn get_atributos(
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<Atributo>, RustApiError> {
    if is_offline(&state) {
        return offline_get_atributos(&state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/atributos"))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_atributos",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "create_atributo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "update_atributo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "delete_atributo",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
