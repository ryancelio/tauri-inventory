use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::config::api_url::get_api_url;
use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::usuarios::{
    CriarUsuarioPayload, LoggedUser, LoginPayload, UpdateUsuarioPayload, UsuarioListFilter,
    UsuarioListing,
};
use crate::offline::database::off_users::{offline_get_usuarios, offline_login};
use crate::{ApiResponse, AppState, RustApiError};

#[derive(Deserialize, Serialize)]
struct LoginResponse {
    token: String,
    user: LoggedUser,
}

#[tauri::command]
pub async fn get_usuarios(
    state: State<'_, AppState>,
    app: AppHandle,
    get_deleted: Option<bool>,
    filter: Option<UsuarioListFilter>,
) -> Result<Vec<UsuarioListing>, RustApiError> {
    if is_offline(&state) {
        return offline_get_usuarios(&state, get_deleted, filter).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let mut url = ctx.url("/usuarios/");
    if let Some(get_deleted) = get_deleted {
        url = format!("{url}?all={get_deleted}");
    }

    let mut request = state.http_client.get(url).bearer_auth(ctx.token);
    if let Some(fltr) = filter {
        request = request.json(&fltr);
    }

    request_json(request, "get_usuarios", &state, &app).await
}

#[tauri::command]
pub async fn criar_usuario(
    payload: CriarUsuarioPayload,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/usuarios"))
        .bearer_auth(ctx.token)
        .json(&payload);
    request_json(request, "criar_usuario", &state, &app).await
}

#[tauri::command]
pub async fn desativar_usuario(
    usuario_id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/usuarios/{usuario_id}")))
        .bearer_auth(ctx.token);
    request_json(request, "desativar_usuario", &state, &app).await
}

#[tauri::command]
pub async fn update_usuario(
    usuario: UpdateUsuarioPayload,
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/usuarios/{id}")))
        .bearer_auth(ctx.token)
        .json(&usuario);

    let body = request_json(request, "update_usuario", &state, &app).await?;

    // Se o próprio usuário logado foi alterado, a sessão local precisa ser
    // renovada (login novamente com os dados atualizados).
    let token_lock = state.user_data.lock().unwrap().clone();
    if let Some(usuario) = token_lock {
        if usuario.id == id {
            logout(state);
        }
    }

    Ok(body)
}

#[tauri::command]
pub async fn login(
    usuario: String,
    senha: String,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<LoggedUser, RustApiError> {
    if is_offline(&state) {
        let user = offline_login(usuario, senha, &state).await?;

        let mut user_lock = state.user_data.lock().unwrap();
        *user_lock = Some(user.clone());

        return Ok(user);
    }

    // Login não tem bearer token: só precisa da URL base.
    let api_url = get_api_url(&app)?;
    let payload = LoginPayload { usuario, senha };
    let request = state
        .http_client
        .post(format!("{api_url}/login"))
        .json(&payload);

    let body: LoginResponse = request_json(request, "login", &state, &app).await?;

    let mut token_lock = state.jws_token.lock().unwrap();
    *token_lock = Some(body.token);

    let mut user_lock = state.user_data.lock().unwrap();
    *user_lock = Some(body.user.clone());

    Ok(body.user)
}

#[tauri::command]
pub fn logout(state: State<'_, AppState>) {
    {
        let mut token_lock = state.jws_token.lock().unwrap();
        *token_lock = None;
    }

    {
        let mut user = state.user_data.lock().unwrap();
        *user = None;
    }
}

#[tauri::command]
pub fn get_user_data(state: State<'_, AppState>) -> Option<LoggedUser> {
    state.user_data.lock().unwrap().clone()
}
