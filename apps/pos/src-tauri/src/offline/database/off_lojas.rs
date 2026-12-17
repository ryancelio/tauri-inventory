use sqlx::Sqlite;
use tauri::{AppHandle, State};

use crate::{
    models::loja::{Loja, SQLiteLoja},
    offline::database::{get_db_pool, offline_db_err},
    AppState, RustApiError,
};

pub async fn offline_get_lojas(
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<Loja>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let lojas = sqlx::query_as::<Sqlite, SQLiteLoja>("SELECT * FROM lojas WHERE deletedAt IS NULL")
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(lojas.into_iter().map(Loja::from).collect())
}
