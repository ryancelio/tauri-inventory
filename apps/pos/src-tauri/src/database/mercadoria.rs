use tauri::{AppHandle, State};

use crate::database::{is_offline, request_json, ApiCtx};
use crate::models::mercadoria::{
    Mercadoria, MercadoriaCreate, MercadoriaFilter, MercadoriaKeyListing, MercadoriaReportResponse,
    MercadoriaSimple, MercadoriaUpdate, PartialMercDB, SimilarMerc, SimilarMercCreate,
    UpdateSimMercIdPayload,
};
use crate::offline::database::off_mercadorias::{
    offline_get_merc_by_key, offline_get_mercadoria_key_listing, offline_get_mercadoria_report,
    offline_get_mercadorias, offline_get_similar_mercs, offline_get_simple_merc,
    offline_get_single_mercadoria,
};
use crate::{database::ApiListResponse, ApiResponse, AppState, RustApiError};

#[tauri::command]
pub async fn get_mercadorias(
    filter: MercadoriaFilter,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiListResponse<Mercadoria>, RustApiError> {
    if is_offline(&state) {
        return offline_get_mercadorias(filter, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/mercadorias"))
        .json(&filter)
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_mercadorias",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_single_mercadoria(
    id: i32,
    get_all: Option<bool>,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Mercadoria, RustApiError> {
    if is_offline(&state) {
        return offline_get_single_mercadoria(id, get_all, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let mut url = ctx.url(&format!("/mercadorias/{id}"));
    if let Some(get_all) = get_all {
        url = format!("{url}?all={get_all}");
    }

    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_single_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_mercadoria_report(
    filter: MercadoriaFilter,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiListResponse<MercadoriaReportResponse>, RustApiError> {
    if is_offline(&state) {
        return offline_get_mercadoria_report(filter, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url("/mercadorias/relatorio"))
        .bearer_auth(ctx.token)
        .json(&filter);
    request_json(
        request,
        "get_mercadoria_report",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_mercadoria_key_listing(
    query: Option<String>,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<MercadoriaKeyListing>, RustApiError> {
    if is_offline(&state) {
        return offline_get_mercadoria_key_listing(query, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let mut url = ctx.url("/mercadorias/keys/listing");
    if let Some(q) = query {
        url = format!("{url}?q={q}");
    }

    let request = state.http_client.get(url).bearer_auth(ctx.token);
    request_json(
        request,
        "get_mercadoria_key_listing",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_mercadoria_by_key(
    key: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Option<MercadoriaKeyListing>, RustApiError> {
    if is_offline(&state) {
        return offline_get_merc_by_key(key, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/mercadorias/keys/{key}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_mercadoria_by_key",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_similar_mercs(
    key: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<SimilarMerc>, RustApiError> {
    if is_offline(&state) {
        return offline_get_similar_mercs(key, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/mercadorias/similar/{key}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_similar_mercs",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

// #[tauri::command]
// pub async fn update_all_similar_mercs(
//     state: State<'_, AppState>,
//     mercadoria: SimilarMercCreate,
//     key: i32,
//     app: AppHandle,
// ) -> Result<ApiResponse, RustApiError> {
//     let ctx = ApiCtx::new(&app, &state)?;
//     let request = state
//         .http_client
//         .put(ctx.url(&format!("/mercadorias/similar/all/{key}")))
//         .bearer_auth(ctx.token)
//         .json(&mercadoria);
//     request_json(request, "update_all_similar_mercs", &state, &app, ctx.session_generation).await
// }

#[tauri::command]
pub async fn update_similar_by_id(
    state: State<'_, AppState>,
    key: i32,
    mercadoria: SimilarMercCreate,
    selected_ids: Vec<String>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let payload = UpdateSimMercIdPayload {
        mercadoria,
        selected_ids,
    };

    let request = state
        .http_client
        .put(ctx.url(&format!("/mercadorias/similar/{key}")))
        .bearer_auth(ctx.token)
        .json(&payload);
    request_json(
        request,
        "update_similar_by_id",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn update_mercadoria(
    mercadoria: MercadoriaUpdate,
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .put(ctx.url(&format!("/mercadorias/{id}")))
        .bearer_auth(ctx.token)
        .json(&mercadoria);
    request_json(
        request,
        "update_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn create_mercadoria(
    mercadoria: MercadoriaCreate,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<PartialMercDB, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .post(ctx.url("/mercadorias"))
        .bearer_auth(ctx.token)
        .json(&mercadoria);
    request_json(
        request,
        "create_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn delete_mercadoria(
    id: i32,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<ApiResponse, RustApiError> {
    let ctx = ApiCtx::for_write(&app, &state)?;
    let request = state
        .http_client
        .delete(ctx.url(&format!("/mercadorias/{id}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "delete_mercadoria",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_mercadorias_simple(
    search: &'_ str,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<MercadoriaSimple>, RustApiError> {
    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/mercadorias/simple?q={search}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_mercadorias_simple",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}

#[tauri::command]
pub async fn get_mercadorias_simple_log(
    search: &'_ str,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<Vec<MercadoriaSimple>, RustApiError> {
    if is_offline(&state) {
        return offline_get_simple_merc(search, &state, &app).await;
    }

    let ctx = ApiCtx::new(&app, &state)?;
    let request = state
        .http_client
        .get(ctx.url(&format!("/mercadorias/simple/log?q={search}")))
        .bearer_auth(ctx.token);
    request_json(
        request,
        "get_mercadorias_simple_log",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
}
