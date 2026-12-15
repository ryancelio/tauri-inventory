use crate::{
    database::atributo::Atributo,
    offline::database::{get_db_pool, offline_db_err},
    AppState, RustApiError,
};

#[derive(serde::Serialize, serde::Deserialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteAtributo {
    pub id: i32,
    pub nome: String,
    pub tipo: String,
    pub created_at: String,
    pub updated_at: String,
}

pub async fn offline_get_atributos(
    state: &tauri::State<'_, AppState>,
) -> Result<Vec<Atributo>, RustApiError> {
    let pool = get_db_pool(state)?;

    let atributos: Vec<SQLiteAtributo> =
        sqlx::query_as("SELECT * FROM atributos WHERE deletedAt IS NULL")
            .fetch_all(&pool)
            .await
            .map_err(offline_db_err)?;

    atributos.into_iter().map(|at| at.try_into()).collect()
}
