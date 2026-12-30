use serde::{de::DeserializeOwned, Deserialize, Serialize};
use tauri::{AppHandle, State};
use tauri_plugin_http::reqwest::{RequestBuilder, Response};

use crate::{api_checks::health_check, log::log_to_default, ApiResponse, AppState, RustApiError};

pub mod atributo;
pub mod audit_logs;
pub mod categoria;
pub mod fabricante;
pub mod grupo;
pub mod loja;
pub mod mercadoria;
pub mod mercadoria_photos;
pub mod restore;
pub mod usuarios;

#[derive(Deserialize, Serialize)]
pub struct ApiListResponse<T> {
    pub data: Vec<T>,
    pub count: i32,
}

/// Shared context for online API commands (resolved base URL + bearer token).
/// Keeps command signatures small and avoids repeating the same two lookups.
pub struct ApiCtx {
    pub api_url: String,
    pub token: String,
    /// Generation of the session the token belongs to. A 401 is only allowed
    /// to lock the session if this is still the current generation.
    pub session_generation: u64,
}

impl ApiCtx {
    pub fn new(app: &AppHandle, state: &State<'_, AppState>) -> Result<Self, RustApiError> {
        // Refuse to issue requests for an idle/absolute-expired session even if
        // the frontend watchdog was throttled or suspended.
        crate::session::enforce_session(state, app);
        let (token, session_generation) = crate::session::current_token_and_generation(state)?;

        Ok(Self {
            api_url: crate::config::api_url::get_api_url(app)?,
            token,
            session_generation,
        })
    }

    /// Resolves the context for a command that mutates data, refusing to run
    /// while the app is in offline mode.
    pub fn for_write(app: &AppHandle, state: &State<'_, AppState>) -> Result<Self, RustApiError> {
        require_online(state)?;
        Self::new(app, state)
    }

    pub fn url(&self, path: &str) -> String {
        format!("{}{}", self.api_url, path)
    }
}

pub fn is_offline(state: &State<'_, AppState>) -> bool {
    state
        .is_offline_mode
        .load(std::sync::atomic::Ordering::Relaxed)
}

/// Guard for commands that mutate data and are not supported offline.
pub fn require_online(state: &State<'_, AppState>) -> Result<(), RustApiError> {
    if is_offline(state) {
        return Err(RustApiError {
            code: 400,
            message: ApiResponse {
                response: "Não é possivel alterar dados em modo offline.".to_string(),
                code: None,
                conflito: None,
            },
        });
    }
    Ok(())
}

pub async fn try_connection(
    request: RequestBuilder,
    identifier: &str,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Response, RustApiError> {
    match request.send().await {
        Ok(val) => Ok(val),
        Err(e) => {
            let _ =
                log_to_default(app, &format!("[{identifier}]: API connection error: {}", e)).await;

            health_check(state, app).await;

            Err(RustApiError {
                code: 503,
                message: ApiResponse {
                    response: "Erro de conexão. Verifique seu acesso à internet, ou entre em contato com o administrador".to_string(),
                 code: None, conflito: None, },
            })
        }
    }
}

async fn get_body<T: DeserializeOwned>(
    app: &AppHandle,
    response: Response,
    identifier: &str,
) -> Result<T, RustApiError> {
    if response.status().is_success() {
        match response.json().await {
            Ok(val) => Ok(val),
            Err(e) => {
                let _ = log_to_default(
                    app,
                    &format!("[{identifier}]: Erro processing response data: {}.", e),
                )
                .await;

                Err(RustApiError {
                    code: 500,
                    message: ApiResponse {
                        response: "Erro Interno. Entre em contato com um administrador".to_string(),
                        code: None,
                        conflito: None,
                    },
                })
            }
        }
    } else {
        let status = response.status();

        // Gets the error from the API response, else returns a generic error
        let error_body = match response.json::<ApiResponse>().await {
            Ok(body) => body,
            Err(e) => {
                let _ = log_to_default(
                    app,
                    &format!("[{identifier}] Failed to decode error body: {}", e),
                )
                .await;
                ApiResponse {
                    response: "Erro desconhecido".to_string(),
                    code: None,
                    conflito: None,
                }
            }
        };

        Err(RustApiError {
            code: status.as_u16(),
            message: error_body,
        })
    }
}

/// Executes a prepared request using the standard connection/error handling.
pub async fn request_json<T: DeserializeOwned>(
    request: RequestBuilder,
    identifier: &str,
    state: &State<'_, AppState>,
    app: &AppHandle,
    session_generation: u64,
) -> Result<T, RustApiError> {
    let response = try_connection(request, identifier, state, app).await?;
    let result = get_body(app, response, identifier).await;

    // Any 401 from a protected request means the access token is no longer
    // accepted (expired, invalid, or the session hit the 8h limit). Lock the
    // session centrally, but only when the request belongs to the current
    // session generation: a late 401 from a pre-refresh/pre-login request must
    // not lock a freshly authenticated session.
    if let Err(ref e) = result {
        if e.code == 401 {
            crate::session::lock_session_if_generation(state, app, session_generation);
        }
    }

    result
}
