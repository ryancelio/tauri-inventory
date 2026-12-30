use tauri::{AppHandle, State};

use crate::{
    database::{is_offline, request_json, ApiCtx},
    models::restore::RestorePreview,
    ApiResponse, AppState, RustApiError,
};

/// Quais linhas excluídas serão restauradas junto com o alvo na mesma transação.
/// Chamado ao abrir o modal de confirmação de restore.
#[tauri::command]
pub async fn get_restore_preview(
    tipo: String,
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<RestorePreview, RustApiError> {
    if is_offline(&state) {
        return Err(RustApiError::from_str(
            "Prévia de restauração indisponível em modo offline.",
        ));
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/restore-preview/{tipo}/{id}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_restore_preview",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn restore_mercadoria(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url(&format!("/mercadorias/{id}/restore")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "restore_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
