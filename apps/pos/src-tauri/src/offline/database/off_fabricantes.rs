use tauri::AppHandle;

use crate::{
    models::fabricante::{Fabricante, SQLiteFabricante},
    offline::database::{get_db_pool, offline_db_err},
    RustApiError,
};

pub async fn offline_get_fabricantes(
    state: &tauri::State<'_, crate::AppState>,
    app: &AppHandle,
    get_deleted: Option<bool>,
) -> Result<Vec<Fabricante>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    // Por padrão esconde os fabricantes deletados (model `paranoid: true`).
    // `get_deleted = true` é usado pelos filtros de auditoria.
    let sql = if get_deleted.unwrap_or(false) {
        "SELECT * FROM fabricantes"
    } else {
        "SELECT * FROM fabricantes WHERE deletedAt IS NULL"
    };

    let fabricantes: Vec<SQLiteFabricante> = sqlx::query_as(sql)
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(fabricantes.into_iter().map(Into::into).collect())
}

pub async fn offline_get_single_fabricante(
    id: i32,
    state: &tauri::State<'_, crate::AppState>,
    app: &AppHandle,
) -> Result<Fabricante, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let fabricante: SQLiteFabricante = sqlx::query_as("SELECT * FROM fabricantes WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(fabricante.into())
}
