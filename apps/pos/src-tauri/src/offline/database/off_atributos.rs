use tauri::AppHandle;

use crate::{
    models::atributo::{Atributo, SQLiteAtributo},
    offline::database::{get_db_pool, offline_db_err},
    AppState, RustApiError,
};

pub async fn offline_get_atributos(
    state: &tauri::State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<Atributo>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let atributos: Vec<SQLiteAtributo> =
        sqlx::query_as("SELECT * FROM Atributos WHERE deletedAt IS NULL")
            .fetch_all(&pool)
            .await
            .map_err(offline_db_err)?;

    atributos.into_iter().map(|at| at.try_into()).collect()
}
