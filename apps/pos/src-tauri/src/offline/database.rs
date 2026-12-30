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
    migrate_usuario_ativo_column(&pool).await?;
    Ok(pool)
}

/// Backups antigos podem ter a coluna `Usuarios.ativo` (0/1). `deletedAt` é
/// agora a única fonte de verdade para inatividade: `ativo = 0` vira
/// `deletedAt = <data de hoje>` e a coluna antiga é removida.
async fn migrate_usuario_ativo_column(pool: &Pool<Sqlite>) -> Result<(), RustApiError> {
    // `PRAGMA table_info` retorna (cid, name, type, notnull, dflt_value, pk);
    // o `FromRow` do sqlx aceita tuples com as primeiras colunas.
    let colunas: Vec<(i64, String)> = sqlx::query_as("PRAGMA table_info(Usuarios)")
        .fetch_all(pool)
        .await
        .map_err(offline_db_err)?;
    if !colunas.iter().any(|(_, nome)| nome == "ativo") {
        return Ok(());
    }

    sqlx::query(
        "UPDATE Usuarios SET deletedAt = date('now', 'localtime') WHERE ativo = 0 AND deletedAt IS NULL",
    )
    .execute(pool)
    .await
    .map_err(offline_db_err)?;

    if let Err(e) = sqlx::query("ALTER TABLE Usuarios DROP COLUMN ativo")
        .execute(pool)
        .await
    {
        println!("Aviso: não foi possível remover a coluna antiga Usuarios.ativo: {e}");
    }

    Ok(())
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn migra_ativo_zero_para_deleted_at_e_remove_coluna() {
        let pool = SqlitePoolOptions::new()
            .connect("sqlite::memory:")
            .await
            .unwrap();

        sqlx::raw_sql(
            "CREATE TABLE Usuarios (
                id INTEGER NOT NULL PRIMARY KEY,
                usuario TEXT NOT NULL UNIQUE,
                ativo INTEGER NOT NULL DEFAULT 1,
                deletedAt TEXT DEFAULT NULL
            );",
        )
        .execute(&pool)
        .await
        .unwrap();

        sqlx::raw_sql(
            "INSERT INTO Usuarios (id, usuario, ativo, deletedAt) VALUES
                (1, 'ana', 1, NULL),
                (2, 'dan', 0, NULL),
                (3, 'eva', 0, '2024-06-01T00:00:00.000Z');",
        )
        .execute(&pool)
        .await
        .unwrap();

        migrate_usuario_ativo_column(&pool).await.unwrap();

        let colunas: Vec<(i64, String)> = sqlx::query_as("PRAGMA table_info(Usuarios)")
            .fetch_all(&pool)
            .await
            .unwrap();
        assert!(
            !colunas.iter().any(|(_, nome)| nome == "ativo"),
            "a coluna antiga deve ser removida"
        );

        let dan: Option<Option<String>> =
            sqlx::query_scalar("SELECT deletedAt FROM Usuarios WHERE id = 2")
                .fetch_optional(&pool)
                .await
                .unwrap();
        let hoje = chrono::Utc::now().format("%Y-%m-%d").to_string();
        assert_eq!(dan.flatten().as_deref(), Some(hoje.as_str()));

        let ana: Option<Option<String>> =
            sqlx::query_scalar("SELECT deletedAt FROM Usuarios WHERE id = 1")
                .fetch_optional(&pool)
                .await
                .unwrap();
        assert_eq!(ana.flatten(), None);

        let eva: String = sqlx::query_scalar("SELECT deletedAt FROM Usuarios WHERE id = 3")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(eva, "2024-06-01T00:00:00.000Z");

        // Roda de novo sem a coluna: deve ser no-op.
        migrate_usuario_ativo_column(&pool).await.unwrap();
    }
}
