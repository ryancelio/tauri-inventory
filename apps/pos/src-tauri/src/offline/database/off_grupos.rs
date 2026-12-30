use std::collections::HashMap;

use tauri::{AppHandle, State};

use crate::{
    models::{
        categoria::SQLiteCategoria,
        grupo::{CategoriaResumo, Grupo, SQLiteGrupo},
    },
    offline::database::{get_db_pool, offline_db_err},
    AppState, RustApiError,
};

pub async fn offline_get_grupos(
    state: &State<'_, AppState>,
    app: &AppHandle,
    get_deleted: Option<bool>,
) -> Result<Vec<Grupo>, RustApiError> {
    let pool = get_db_pool(state, app)?;
    let get_deleted = get_deleted.unwrap_or(false);

    let grupos_sql = if get_deleted {
        "SELECT * FROM Grupos"
    } else {
        "SELECT * FROM Grupos WHERE deletedAt IS NULL"
    };
    let grupos: Vec<SQLiteGrupo> = sqlx::query_as(grupos_sql)
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)?;

    let categorias_sql = if get_deleted {
        "SELECT * FROM Categorias"
    } else {
        "SELECT * FROM Categorias WHERE deletedAt IS NULL"
    };
    let categorias: Vec<SQLiteCategoria> = sqlx::query_as(categorias_sql)
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)?;

    let mut categorias_por_grupo: HashMap<i32, Vec<CategoriaResumo>> = HashMap::new();

    for categoria in categorias {
        let grupo_id = categoria.grupo_id;
        categorias_por_grupo
            .entry(grupo_id)
            .or_default()
            .push(categoria.into());
    }

    let grupos = grupos
        .into_iter()
        .map(|g| {
            let categorias = categorias_por_grupo.remove(&g.id).unwrap_or_default();
            g.into_grupo(categorias)
        })
        .collect();

    Ok(grupos)
}
