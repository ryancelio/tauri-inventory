use std::collections::HashMap;

use tauri::{AppHandle, State};

use crate::{
    models::{
        categoria::{Categoria, SQLiteCategoria},
        grupo::{GrupoDB, SQLiteGrupo},
    },
    offline::database::{get_db_pool, offline_db_err},
    AppState, RustApiError,
};

pub async fn offline_get_categorias(
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<Categoria>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let categorias: Vec<SQLiteCategoria> =
        sqlx::query_as("SELECT * FROM Categorias WHERE deletedAt IS null")
            .fetch_all(&pool)
            .await
            .map_err(offline_db_err)?;

    let grupos: Vec<SQLiteGrupo> = sqlx::query_as("SELECT * FROM Grupos WHERE deletedAt IS NULL")
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)?;

    let grupos_por_id: HashMap<i32, GrupoDB> =
        grupos.into_iter().map(|g| (g.id, g.into())).collect();

    let response = categorias
        .into_iter()
        .filter_map(|c| {
            let grupo = grupos_por_id.get(&c.grupo_id)?.clone();

            Some(c.into_categoria(grupo))
        })
        .collect();

    Ok(response)
}

pub async fn offline_get_single_categoria(
    id: i32,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Categoria, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let categoria: SQLiteCategoria = sqlx::query_as("SELECT * FROM Categorias WHERE id = ?")
        .bind(id)
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    let grupo: SQLiteGrupo = sqlx::query_as("SELECT * FROM Grupos WHERE id = ?")
        .bind(categoria.grupo_id)
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(categoria.into_categoria(grupo.into()))
}
