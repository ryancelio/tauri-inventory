use keyring::Entry;
use sqlx::{
    sqlite::{SqliteConnectOptions, SqlitePoolOptions},
    Pool, Sqlite,
};
use tauri::AppHandle;

use crate::{config::local_db_path::get_local_db_path, ApiResponse, AppState, RustApiError};

pub mod off_atributos;
pub mod off_audit_logs;
pub mod off_categorias;
pub mod off_fabricantes;
pub mod off_filters;
pub mod off_grupos;
pub mod off_lojas;
pub mod off_mercadorias;
pub mod off_users;

/// Erro padrão para falhas de consulta no banco local.
/// Evita repetir o mesmo `RustApiError` em cada `fetch` dos módulos `off_*`.
pub fn offline_db_err(err: impl std::fmt::Display) -> RustApiError {
    RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Erro ao executar a consulta no modo offline: {err}"),
            code: None,
            conflito: None,
        },
    }
}

/// Returns the local DB pool without checking session state. Only for the
/// local authentication path (login / re-authentication modal).
pub(crate) fn get_raw_db_pool(
    state: &tauri::State<'_, AppState>,
) -> Result<sqlx::Pool<sqlx::Sqlite>, RustApiError> {
    match state.db.lock().unwrap().clone() {
        Some(val) => Ok(val),
        None => Err(RustApiError {
            code: 500,
            message: crate::ApiResponse {
                response: "Banco de dados local indisponível no momento.".to_string(),
                code: None,
                conflito: None,
            },
        }),
    }
}

/// Pool access for authenticated offline data commands. Refuses to serve data
/// once the offline session is locked or idle-expired, so expiry is enforced
/// in Rust even if the frontend timer is suspended. Also emits the expiry
/// event so the UI locks even when no frontend watchdog/poll is running.
pub fn get_db_pool(
    state: &tauri::State<'_, AppState>,
    app: &AppHandle,
) -> Result<sqlx::Pool<sqlx::Sqlite>, RustApiError> {
    crate::session::enforce_session(state, app);
    if crate::session::is_locked_or_expired(state) {
        return Err(RustApiError {
            code: 401,
            message: crate::ApiResponse {
                response: "Sessão expirada, faça login novamente.".to_string(),
                code: None,
                conflito: None,
            },
        });
    }

    get_raw_db_pool(state)
}

pub async fn create_db_connection(app: &AppHandle) -> Result<Pool<Sqlite>, RustApiError> {
    let db_pass = get_db_pass()?;

    let db_path = get_local_db_path(&app).await?;

    let options = SqliteConnectOptions::new()
        .filename(db_path)
        .pragma("key", db_pass);

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await
        .map_err(|_| RustApiError {
            code: 400,
            message: ApiResponse {
                response: "Banco de dados nao disponivel. Não é possivel entrar em modo offline"
                    .to_string(),
                code: None,
                conflito: None,
            },
        })?;

    ensure_legacy_table_views(&pool).await?;
    Ok(pool)
}

/// Older backups used lowercase/singular/underscored table names. SQLite
/// matches identifiers case-insensitively, so case-only renames need no help,
/// but these three changed the actual name. Expose the canonical name as a
/// read-only view when the legacy table is present. Offline writes are
/// online-only, so a view is enough; new backups already have real tables.
async fn ensure_legacy_table_views(pool: &Pool<Sqlite>) -> Result<(), RustApiError> {
    const LEGACY_TABLE_VIEWS: [(&str, &str); 3] = [
        ("Categorias", "categoria"),
        ("MercadoriaAtributos", "Mercadoria_Atributos"),
        ("AuditLogs", "AuditLog"),
    ];

    for (canonical, legacy) in LEGACY_TABLE_VIEWS {
        let exists: Option<i32> = sqlx::query_scalar(
            "SELECT 1 FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?",
        )
        .bind(canonical)
        .fetch_optional(pool)
        .await
        .map_err(offline_db_err)?;
        if exists.is_some() {
            continue;
        }

        let legacy_exists: Option<i32> =
            sqlx::query_scalar("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
                .bind(legacy)
                .fetch_optional(pool)
                .await
                .map_err(offline_db_err)?;
        if legacy_exists.is_none() {
            continue;
        }

        sqlx::query(&format!(
            "CREATE VIEW IF NOT EXISTS \"{canonical}\" AS SELECT * FROM \"{legacy}\""
        ))
        .execute(pool)
        .await
        .map_err(offline_db_err)?;
    }

    Ok(())
}

const APP_SERVICE: &str = "EstoqueCelioMoveis";
const DB_ACCOUNT: &str = "CelioMoveis";

pub fn get_db_pass() -> Result<String, RustApiError> {
    let entry = Entry::new(APP_SERVICE, DB_ACCOUNT).map_err(|e| RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Erro ao obter senha no banco de dados: {e}"),
            code: None,
            conflito: None,
        },
    })?;

    entry.get_password().map_err(|e| RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Erro ao obter senha no banco de dados: {e}"),
            code: None,
            conflito: None,
        },
    })
}

#[tauri::command]
pub async fn set_db_pass(pass: String) -> Result<ApiResponse, RustApiError> {
    let entry = Entry::new(APP_SERVICE, DB_ACCOUNT).map_err(|e| RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Erro ao salvar senha no banco de dados: {e}"),
            code: None,
            conflito: None,
        },
    })?;

    entry.set_password(&pass).map_err(|e| RustApiError {
        code: 500,
        message: ApiResponse {
            response: format!("Erro ao salvar senha no banco de dados: {e}"),
            code: None,
            conflito: None,
        },
    })?;

    Ok(ApiResponse {
        response: String::from("Senha salva com sucesso!"),
        code: None,
        conflito: None,
    })
}
