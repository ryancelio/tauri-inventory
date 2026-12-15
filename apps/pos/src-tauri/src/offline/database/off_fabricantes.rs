use crate::{
    database::fabricante::Fabricante,
    offline::database::{get_db_pool, offline_db_err},
    RustApiError,
};

#[derive(Debug, serde::Deserialize, serde::Serialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteFabricante {
    pub id: i32,
    pub nome: String,
    pub created_at: String,
    pub updated_at: String,
}

pub async fn offline_get_fabricantes(
    state: &tauri::State<'_, crate::AppState>,
    get_deleted: Option<bool>,
) -> Result<Vec<Fabricante>, RustApiError> {
    let pool = get_db_pool(state)?;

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
) -> Result<Fabricante, RustApiError> {
    let pool = get_db_pool(state)?;

    let fabricante: SQLiteFabricante = sqlx::query_as("SELECT * FROM fabricantes WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(fabricante.into())
}
