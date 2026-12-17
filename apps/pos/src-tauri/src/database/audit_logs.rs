use tauri::{AppHandle, State};

use crate::{
    database::{is_offline, request_json, ApiCtx, ApiListResponse},
    models::audit_logs::AuditLog,
    offline::database::off_audit_logs::{
        offline_get_all_audit_logs, offline_get_fabricante_logs, offline_get_loja_logs,
        offline_get_mercadoria_logs, offline_get_usuario_logs,
    },
    AppState, RustApiError,
};

/// Monta a URL de listagem de logs. Os três filtros opcionais são iguais em
/// todas as rotas, então ficam centralizados aqui (a ordem dos parâmetros é a
/// mesma de antes).
fn logs_url(
    ctx: &ApiCtx,
    path: &str,
    page: &str,
    user_id: Option<i32>,
    action: Option<&str>,
    level: Option<&str>,
) -> String {
    let mut url = ctx.url(&format!("{path}?page={page}"));

    if let Some(user_id) = user_id {
        url = format!("{url}&userId={user_id}");
    }
    if let Some(action) = action {
        url = format!("{url}&action={action}");
    }
    if let Some(level) = level {
        url = format!("{url}&level={level}");
    }

    url
}

#[tauri::command]
pub async fn get_logs_mercadoria(
    state: State<'_, AppState>,
    app: AppHandle,
    page: &'_ str,
    user_id: Option<i32>,
    merc_id: i32,
    action: Option<&'_ str>,
    level: Option<&'_ str>,
) -> Result<ApiListResponse<AuditLog>, RustApiError> {
    if is_offline(&state) {
        return offline_get_mercadoria_logs(&state, &app, page, merc_id, user_id, action, level)
            .await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let url = logs_url(
        &ctx,
        &format!("/logs/mercadoria/{merc_id}"),
        page,
        user_id,
        action,
        level,
    );
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_logs_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_logs_all(
    state: State<'_, AppState>,
    app: AppHandle,
    page: &'_ str,
    user_id: Option<i32>,
    action: Option<&'_ str>,
    level: Option<&'_ str>,
) -> Result<ApiListResponse<AuditLog>, RustApiError> {
    if is_offline(&state) {
        return offline_get_all_audit_logs(&state, &app, page, user_id, action, level).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let url = logs_url(&ctx, "/logs/all/", page, user_id, action, level);
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_logs_all",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_logs_usuario(
    state: State<'_, AppState>,
    app: AppHandle,
    page: &'_ str,
    user_id: Option<i32>,
    user_id_target: i32,
    action: Option<&'_ str>,
    level: Option<&'_ str>,
) -> Result<ApiListResponse<AuditLog>, RustApiError> {
    if is_offline(&state) {
        return offline_get_usuario_logs(
            &state,
            &app,
            page,
            user_id_target,
            user_id,
            action,
            level,
        )
        .await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let url = logs_url(
        &ctx,
        &format!("/logs/usuario/{user_id_target}"),
        page,
        user_id,
        action,
        level,
    );
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_logs_usuario",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_logs_fabricante(
    state: State<'_, AppState>,
    app: AppHandle,
    page: &'_ str,
    fabricante_id: i32,
    user_id: Option<i32>,
    action: Option<&'_ str>,
    level: Option<&'_ str>,
) -> Result<ApiListResponse<AuditLog>, RustApiError> {
    if is_offline(&state) {
        return offline_get_fabricante_logs(
            &state,
            &app,
            page,
            fabricante_id,
            user_id,
            action,
            level,
        )
        .await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let url = logs_url(
        &ctx,
        &format!("/logs/fabricante/{fabricante_id}"),
        page,
        user_id,
        action,
        level,
    );
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_logs_fabricante",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_logs_loja(
    state: State<'_, AppState>,
    app: AppHandle,
    page: &'_ str,
    loja_id: i32,
    user_id: Option<i32>,
    action: Option<&'_ str>,
    level: Option<&'_ str>,
) -> Result<ApiListResponse<AuditLog>, RustApiError> {
    if is_offline(&state) {
        return offline_get_loja_logs(&state, &app, page, loja_id, user_id, action, level).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let url = logs_url(
        &ctx,
        &format!("/logs/loja/{loja_id}"),
        page,
        user_id,
        action,
        level,
    );
    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_logs_loja",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
