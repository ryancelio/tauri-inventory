use std::{fs, sync::atomic::Ordering};

use tauri::{AppHandle, State};

use crate::{
    config::local_db_path::get_local_db_path, offline::database::create_db_connection, ApiResponse,
    AppState, RustApiError,
};

pub mod backups;
pub mod database;

#[tauri::command]
pub async fn set_offline_mode(
    val: bool,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let pool;
    if val == true {
        pool = Some(create_db_connection(&app).await?);
    } else {
        pool = None;
    }

    let mut db = state.db.lock().unwrap();
    *db = pool;
    drop(db);

    let was_offline = state.is_offline_mode.swap(val, Ordering::SeqCst);

    if val != was_offline {
        if val {
            // Online -> offline: keep the authenticated user working, but
            // drop the JWT (and its 8h cap) and continue as an offline session
            // with the remaining idle window.
            crate::session::convert_online_to_offline(&state, &app);
        } else {
            // Offline -> online: there is no online token, so force a clean
            // logout. The reconnect flow navigates to the login page and the
            // next login obtains a fresh online JWT.
            crate::session::clear_session(&state);
        }
    }

    Ok(ApiResponse {
        response: "Modo offline ativo com sucesso".to_string(),
        code: None,
        conflito: None,
    })
}

#[tauri::command]
pub fn get_offline_mode(state: State<'_, AppState>) -> bool {
    crate::database::is_offline(&state)
}

#[tauri::command]
pub async fn check_db_exists(app: AppHandle) -> Result<bool, RustApiError> {
    let db_path = get_local_db_path(&app).await?;
    match fs::exists(db_path) {
        Ok(val) => return Ok(val),
        Err(_) => {
            return Err(RustApiError {
                code: 404,
                message: ApiResponse {
                    response: "Banco de dados inexistente".to_string(),
                    code: None,
                    conflito: None,
                },
            })
        }
    }
}
