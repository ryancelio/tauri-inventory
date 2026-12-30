use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::categoria::{Categoria, CategoriaDBSent};
use crate::offline::database::off_categorias::offline_get_categorias;
use crate::{ApiResponse, AppState, RustApiError};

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
    request_json(
        request,
        "create_categoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_categorias(
    state: State<'_, AppState>,
    app: AppHandle,
    get_deleted: Option<bool>,
) -> Result<Vec<Categoria>, RustApiError> {
    if is_offline(&state) {
        return offline_get_categorias(&state, &app, get_deleted).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let mut url = ctx.url("/categorias");
    if let Some(get_deleted) = get_deleted {
        url = format!("{url}?all={get_deleted}");
    }
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_categorias",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "update_categoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "delete_categoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "reassign_categoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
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
    request_json(
        request,
        "get_categoria_merc_count",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn restore_categoria(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url(&format!("/categorias/{id}/restore")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "restore_categoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
