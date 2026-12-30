use std::collections::HashMap;

use sqlx::QueryBuilder;
use tauri::{AppHandle, State};

use crate::{
    database::ApiListResponse,
    models::{
        categoria::Categoria,
        fabricante::Fabricante,
        mercadoria::{
            Mercadoria, MercadoriaFilter, MercadoriaKeyListing, MercadoriaReportResponse,
            MercadoriaSimple, SQLiteMercadoria, SQLiteSimilarMerc, SimilarMerc,
        },
    },
    offline::database::{
        get_db_pool,
        off_categorias::{offline_get_categorias, offline_get_single_categoria},
        off_fabricantes::{offline_get_fabricantes, offline_get_single_fabricante},
        off_filters::{build_mercadorias_query, MERCADORIAS_SELECT},
        offline_db_err,
    },
    AppState, RustApiError,
};

pub async fn offline_get_mercadorias(
    filter: MercadoriaFilter,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<ApiListResponse<Mercadoria>, RustApiError> {
    let mut builder = build_mercadorias_query(&filter, false, false);
    let pool = get_db_pool(state, app)?;

    let query = builder.build_query_as::<SQLiteMercadoria>();

    let mercadorias = query.fetch_all(&pool).await.map_err(offline_db_err)?;

    let categorias = offline_get_categorias(state, app, None).await?;
    let fabricantes = offline_get_fabricantes(state, app, None).await?;

    let categorias_por_id: HashMap<i32, Categoria> =
        categorias.into_iter().map(|c| (c.id, c)).collect();
    let fabricantes_por_id: HashMap<i32, Fabricante> =
        fabricantes.into_iter().map(|f| (f.id, f)).collect();

    let mercadorias = mercadorias
        .into_iter()
        .map(|m| m.into_mercadoria(&fabricantes_por_id, &categorias_por_id))
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .flatten()
        .collect();

    let count: i32 = build_mercadorias_query(&filter, true, false)
        .build_query_scalar()
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(ApiListResponse {
        data: mercadorias,
        count: count,
    })
}

pub async fn offline_get_single_mercadoria(
    id: i32,
    get_all: Option<bool>,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Mercadoria, RustApiError> {
    let pool = get_db_pool(state, app)?;

    // Por padrão esconde as mercadorias deletadas (espelhando o `paranoid: true`
    // do modelo). `get_all = true` é usado pelos filtros de auditoria, que
    // precisam acessar registros deletados.
    let deleted_clause = if get_all.unwrap_or(false) {
        ""
    } else {
        " AND deletedAt IS NULL"
    };

    let mercadoria: SQLiteMercadoria =
        sqlx::query_as(&format!("{MERCADORIAS_SELECT}WHERE id = ?{deleted_clause}"))
            .bind(id)
            .fetch_one(&pool)
            .await
            .map_err(offline_db_err)?;

    let fabricante = offline_get_single_fabricante(mercadoria.fabricante_id, state, app).await?;
    let categoria = offline_get_single_categoria(mercadoria.categoria_id, state, app).await?;

    mercadoria.into_mercadoria_com(fabricante, categoria)
}

pub async fn offline_get_similar_mercs(
    key: i32,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<SimilarMerc>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    let sim_mercs: Vec<SQLiteSimilarMerc> = sqlx::query_as(
        r#"SELECT
    Mercadorias.id,
    Mercadorias.key,
    Mercadorias.descricao,
    Mercadorias.precoVenda,
    (
        SELECT json_group_array(
            json_object(
                'id', a.id,
                'nome', a.nome,
                'tipo', a.tipo,
                'valor', ma.valor
            )
        )
        FROM MercadoriaAtributos ma
        JOIN Atributos a ON a.id = ma.atributoId
        WHERE ma.mercadoriaId = Mercadorias.id
    ) AS caracteristicasJson,
    (
        SELECT json_group_array(
            json_object(
                'id', e.id,
                'estoque', e.estoque,
                'createdAt', e.createdAt,
                'updatedAt', e.updatedAt,
                'loja', json_object(
                    'id', l.id,
                    'nome', l.nome,
                    'CNPJ', l.CNPJ,
                    'createdAt', l.createdAt,
                    'updatedAt', l.updatedAt
                )
            )
        )
        FROM Estoques e
        JOIN Lojas l ON l.id = e.lojaId
        WHERE e.mercadoriaId = Mercadorias.id
          AND e.deletedAt IS NULL
          AND l.deletedAt IS NULL
    ) AS estoqueJson
FROM Mercadorias
WHERE key = ?"#,
    )
    .bind(key)
    .fetch_all(&pool)
    .await
    .map_err(offline_db_err)?;

    sim_mercs
        .into_iter()
        .map(SQLiteSimilarMerc::into_mercadoria)
        .collect()
}

pub async fn offline_get_mercadoria_report(
    mut filter: MercadoriaFilter,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<ApiListResponse<MercadoriaReportResponse>, RustApiError> {
    filter.limit = Some(-1); // No Limit
    let mut builder = build_mercadorias_query(&filter, false, false);
    let pool = get_db_pool(state, app)?;

    let query = builder.build_query_as::<SQLiteMercadoria>();

    let mercadorias = query.fetch_all(&pool).await.map_err(offline_db_err)?;

    let fabricantes = offline_get_fabricantes(state, app, None).await?;

    let fabricantes_por_id: HashMap<i32, Fabricante> =
        fabricantes.into_iter().map(|f| (f.id, f)).collect();

    let mercadorias = mercadorias
        .into_iter()
        .map(|m| m.into_report(&fabricantes_por_id))
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .flatten()
        .collect();

    let count: i32 = build_mercadorias_query(&filter, true, false)
        .build_query_scalar()
        .fetch_one(&pool)
        .await
        .map_err(offline_db_err)?;

    Ok(ApiListResponse {
        data: mercadorias,
        count: count,
    })
}

pub async fn offline_get_mercadoria_key_listing(
    query: Option<String>,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<MercadoriaKeyListing>, RustApiError> {
    let mut builder = QueryBuilder::new(
        r#"
        SELECT
            m.id,
            m.`key`,
            m.descricao
        FROM Mercadorias AS m
        INNER JOIN (
            SELECT `key`, MIN(id) AS id
            FROM Mercadorias
        "#,
    );
    if let Some(query) = query {
        builder.push(" WHERE descricao LIKE ");
        builder.push_bind(format!("%{}%", query));
    }

    builder.push(
        r#"
            GROUP BY `key`
        ) AS examples
            ON examples.`key` = m.`key`
            AND examples.id = m.id
        ORDER BY m.`key`
        LIMIT 50
        "#,
    );

    let pool = get_db_pool(state, app)?;
    builder
        .build_query_as()
        .fetch_all(&pool)
        .await
        .map_err(offline_db_err)
}

pub async fn offline_get_merc_by_key(
    key: i32,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Option<MercadoriaKeyListing>, RustApiError> {
    let pool = get_db_pool(state, app)?;
    let merc = sqlx::query_as(
        r#"
SELECT
    m.id,
    m.key,
    m.descricao
FROM Mercadorias AS m
INNER JOIN (
    SELECT key , MIN(id) AS id
    FROM Mercadorias
    WHERE key = ?
    GROUP BY key
)   AS examples
    ON examples.key = m.key
    AND examples.id = m.id
LIMIT 1
"#,
    )
    .bind(key)
    .fetch_optional(&pool)
    .await
    .map_err(offline_db_err)?;

    Ok(merc)
}

pub async fn offline_get_simple_merc(
    search: &'_ str,
    state: &State<'_, AppState>,
    app: &AppHandle,
) -> Result<Vec<MercadoriaSimple>, RustApiError> {
    let pool = get_db_pool(state, app)?;

    sqlx::query_as::<_, MercadoriaSimple>(
        "SELECT id,descricao FROM Mercadorias WHERE descricao LIKE ? ORDER BY descricao ASC LIMIT 100",
    )
    .bind(format!("%{}%", search.to_ascii_lowercase()))
    .fetch_all(&pool)
    .await
    .map_err(offline_db_err)
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::*;
    use crate::models::{
        categoria::Categoria,
        estoque::Estoque,
        grupo::GrupoDB,
        loja::Loja,
        mercadoria::{parse_association_column, Caracteristicas},
    };

    /// Cria o schema offline mínimo (mesmo DDL de
    /// `apps/api/src/helpers/SqliteTablesStrings.ts`) com uma mercadoria que
    /// possui duas lojas em estoque e duas mercadorias extras para exercitar
    /// paginação/ordenação.
    async fn seed_pool() -> sqlx::SqlitePool {
        let pool = sqlx::SqlitePool::connect("sqlite::memory:")
            .await
            .expect("falha ao abrir o banco em memória");

        let schema = r#"
        CREATE TABLE Mercadorias (
            id INTEGER PRIMARY KEY,
            key INTEGER NOT NULL,
            descricao TEXT NOT NULL,
            precoCusto REAL NOT NULL DEFAULT 0.00,
            precoVenda REAL NOT NULL DEFAULT 0.00,
            observacoes TEXT,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL,
            fabricanteId INTEGER,
            categoriaId INTEGER,
            deletedAt TEXT
        );
        CREATE TABLE Atributos (
            id INTEGER PRIMARY KEY,
            tipo TEXT NOT NULL,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL,
            nome TEXT NOT NULL,
            deletedAt TEXT
        );
        CREATE TABLE MercadoriaAtributos (
            valor TEXT NOT NULL,
            mercadoriaId INTEGER NOT NULL,
            atributoId INTEGER NOT NULL,
            PRIMARY KEY (mercadoriaId, atributoId)
        );
        CREATE TABLE Lojas (
            id INTEGER NOT NULL PRIMARY KEY,
            nome TEXT NOT NULL,
            CNPJ TEXT NOT NULL,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL,
            deletedAt TEXT DEFAULT NULL
        );
        CREATE TABLE Estoques (
            id INTEGER NOT NULL PRIMARY KEY,
            mercadoriaId INTEGER NOT NULL,
            lojaId INTEGER NOT NULL,
            estoque INTEGER NOT NULL DEFAULT 0,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL,
            deletedAt TEXT DEFAULT NULL
        );
        CREATE INDEX idx_Estoques_mercadoriaId ON Estoques (mercadoriaId);

        INSERT INTO Mercadorias VALUES
            (1, 10, 'CAMISETA PRETA', 25.5, 59.9, NULL,
                '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', 1, 1, NULL),
            (2, 11, 'CAMISETA BRANCA', 30, 70, NULL,
                '2024-01-02T00:00:00.000Z', '2024-01-02T00:00:00.000Z', 1, 1, NULL);

        INSERT INTO Atributos VALUES
            (1, 'text', '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', 'cor', NULL);
        INSERT INTO MercadoriaAtributos VALUES ('preto', 1, 1);

        INSERT INTO Lojas VALUES
            (1, 'Timoteo', '12.345.678/0001-99', '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', NULL),
            (2, 'Coronel Fabriciano', '98.765.432/0001-11', '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', NULL),
            (3, 'Loja Apagada', '00.000.000/0001-00', '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', '2024-06-01T00:00:00.000Z');

        INSERT INTO Estoques VALUES
            (1, 1, 1, 5, '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', NULL),
            (2, 1, 2, 7, '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', NULL),
            -- soft-deleted: espelhando `paranoid: true`, não pode aparecer no payload
            (3, 1, 3, 99, '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', '2024-06-01T00:00:00.000Z');
        "#;

        sqlx::raw_sql(schema)
            .execute(&pool)
            .await
            .expect("falha ao semear");
        pool
    }

    fn lookup_maps() -> (HashMap<i32, Fabricante>, HashMap<i32, Categoria>) {
        let fabricantes = HashMap::from([(
            1,
            Fabricante {
                id: 1,
                nome: "Nike".to_string(),
                created_at: "2024-01-01T00:00:00.000Z".to_string(),
                updated_at: "2024-01-01T00:00:00.000Z".to_string(),
                deleted_at: None,
            },
        )]);

        let categorias = HashMap::from([(
            1,
            Categoria {
                id: 1,
                nome: "Roupas".to_string(),
                grupo: GrupoDB {
                    id: 1,
                    nome: "Vestuario".to_string(),
                    created_at: "2024-01-01T00:00:00.000Z".to_string(),
                    updated_at: "2024-01-01T00:00:00.000Z".to_string(),
                    deleted_at: None,
                },
                created_at: "2024-01-01T00:00:00.000Z".to_string(),
                updated_at: "2024-01-01T00:00:00.000Z".to_string(),
                deleted_at: None,
            },
        )]);

        (fabricantes, categorias)
    }

    /// Executa a projeção crua (sem passar por `into_mercadoria`) e devolve as
    /// linhas como `serde_json::Value`, para inspecionar as colunas aliases.
    async fn fetch_raw_rows(pool: &sqlx::SqlitePool) -> Vec<Value> {
        // Só as duas colunas-aliase interessam: queremos conferir que elas existem
        // na projeção e que não vazam para o payload final.
        #[derive(sqlx::FromRow)]
        #[sqlx(rename_all = "camelCase")]
        struct Aliases {
            caracteristicas_json: Option<String>,
            estoque_json: Option<String>,
        }

        let rows: Vec<Aliases> =
            sqlx::query_as(&format!("{MERCADORIAS_SELECT}WHERE deletedAt IS NULL"))
                .fetch_all(pool)
                .await
                .expect("a projeção deve ser executável");

        let _ = rows[0].caracteristicas_json.as_ref();

        rows.iter()
            .map(|row| {
                json!({
                    "caracteristicasJson": row.caracteristicas_json,
                    "estoqueJson": row.estoque_json,
                })
            })
            .collect()
    }

    async fn fetch_mercadorias(pool: &sqlx::SqlitePool) -> Vec<Mercadoria> {
        let filter = MercadoriaFilter::default();
        let rows: Vec<SQLiteMercadoria> = build_mercadorias_query(&filter, false, false)
            .build_query_as()
            .fetch_all(pool)
            .await
            .expect("falha ao executar MERCADORIAS_SELECT");

        let (fabricantes, categorias) = lookup_maps();
        rows.into_iter()
            .map(|m| m.into_mercadoria(&fabricantes, &categorias))
            .collect::<Result<Vec<_>, _>>()
            .expect("conversão de mercadoria não deveria falhar no fixture")
            .into_iter()
            .flatten()
            .collect()
    }

    #[tokio::test]
    async fn estoque_json_produz_o_mesmo_objeto_da_api_online() {
        let pool = seed_pool().await;
        let mercadorias = fetch_mercadorias(&pool).await;
        let camiseta_preta = mercadorias
            .iter()
            .find(|m| m.id == 1)
            .expect("mercadoria 1 não retornada");

        assert_eq!(
            serde_json::to_value(&camiseta_preta.estoque).unwrap(),
            json!([
                {
                    "id": 1,
                    "estoque": 5,
                    "createdAt": "2024-01-01T00:00:00.000Z",
                    "updatedAt": "2024-01-01T00:00:00.000Z",
                    "loja": {
                        "id": 1,
                        "nome": "Timoteo",
                        "CNPJ": "12.345.678/0001-99",
                        "createdAt": "2024-01-01T00:00:00.000Z",
                        "updatedAt": "2024-01-01T00:00:00.000Z",
                    },
                },
                {
                    "id": 2,
                    "estoque": 7,
                    "createdAt": "2024-01-01T00:00:00.000Z",
                    "updatedAt": "2024-01-01T00:00:00.000Z",
                    "loja": {
                        "id": 2,
                        "nome": "Coronel Fabriciano",
                        "CNPJ": "98.765.432/0001-11",
                        "createdAt": "2024-01-01T00:00:00.000Z",
                        "updatedAt": "2024-01-01T00:00:00.000Z",
                    },
                },
            ]),
            "o array `estoque` deve bater com a interface `Estoque` de packages/types"
        );
    }

    #[tokio::test]
    async fn estoque_apagado_e_loja_apagada_nao_sao_retornados() {
        let pool = seed_pool().await;
        let mercadorias = fetch_mercadorias(&pool).await;
        let camiseta_preta = mercadorias.iter().find(|m| m.id == 1).unwrap();

        // A loja 3 está soft-deleted e o estoque 3 também; nenhum dos dois pode
        // aparecer no payload, igual ao que o Sequelize faria com `paranoid: true`.
        assert_eq!(
            camiseta_preta.estoque.len(),
            2,
            "linhas soft-deleted devem ser filtradas"
        );
        assert!(
            camiseta_preta.estoque.iter().all(|e| e.loja.id != 3),
            "loja soft-deleted não pode ser associada"
        );
    }

    #[tokio::test]
    async fn mercadoria_sem_estoque_retorna_array_vazio() {
        let pool = seed_pool().await;
        let mercadorias = fetch_mercadorias(&pool).await;
        let camiseta_branca = mercadorias.iter().find(|m| m.id == 2).unwrap();

        assert!(
            camiseta_branca.estoque.is_empty(),
            "sem registros o Sequelize devolve `[]`, nunca `null`"
        );
        assert_eq!(
            serde_json::to_value(&camiseta_branca.estoque).unwrap(),
            json!([]),
        );
    }

    #[tokio::test]
    async fn mercadoria_serializada_mantem_o_formato_do_frontend() {
        let pool = seed_pool().await;
        let mercadorias = fetch_mercadorias(&pool).await;
        let camiseta_preta = mercadorias.iter().find(|m| m.id == 1).unwrap();
        let payload = serde_json::to_value(camiseta_preta).unwrap();

        // `IMercadoria` de packages/types/database/Mercadoria/Read.ts
        let expected_keys = [
            "id",
            "key",
            "descricao",
            "fabricante",
            "categoria",
            "caracteristicas",
            "estoque",
            "observacoes",
            "precoCusto",
            "precoVenda",
            "createdAt",
            "updatedAt",
        ];

        let mut actual_keys: Vec<&String> = payload.as_object().unwrap().keys().collect();
        actual_keys.sort();
        let mut sorted_expected = expected_keys.to_vec();
        sorted_expected.sort();

        assert_eq!(
            actual_keys, sorted_expected,
            "o payload offline deve ter exatamente as chaves de `IMercadoria`"
        );
    }

    #[tokio::test]
    async fn coluna_estoque_json_e_omitida_do_payload() {
        let pool = seed_pool().await;
        let raw = fetch_raw_rows(&pool).await;

        // `caracteristicasJson` / `estoqueJson` são colunas auxiliares do SQLite:
        // precisam virar `caracteristicas` / `estoque`, nunca vazar para o front-end.
        for row in raw {
            assert!(row.get("estoqueJson").is_some());
            assert!(row.get("estoque").is_none());
            assert!(row.get("caracteristicasJson").is_some());
            assert!(row.get("caracteristicas").is_none());
        }
    }

    #[tokio::test]
    async fn loja_serializa_cnpj_em_caixa_alta() {
        // A API entrega `CNPJ` ( maiúsculo ) — `packages/types/database/Loja.ts`.
        let loja = Loja {
            id: 1,
            nome: "Loja 02".to_string(),
            cnpj: "12.345.678/0001-99".to_string(),
            created_at: "2024-01-01T00:00:00.000Z".to_string(),
            updated_at: "2024-01-01T00:00:00.000Z".to_string(),
        };

        assert_eq!(
            serde_json::to_value(&loja).unwrap(),
            json!({
                "id": 1,
                "nome": "Loja 02",
                "CNPJ": "12.345.678/0001-99",
                "createdAt": "2024-01-01T00:00:00.000Z",
                "updatedAt": "2024-01-01T00:00:00.000Z",
            }),
        );
    }

    #[test]
    fn coluna_ausente_resulta_em_vazio() {
        assert!(
            parse_association_column::<Estoque>(None, "estoqueJson")
                .unwrap()
                .is_none(),
            "sem a coluna, o chamador aplica o fallback `vec![]`"
        );
        assert!(
            parse_association_column::<Caracteristicas>(None, "caracteristicasJson")
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn json_invalido_resulta_em_erro_e_nao_em_panic() {
        let err = parse_association_column::<Estoque>(Some("{nao é json"), "estoqueJson")
            .expect_err("deve reportar erro em vez de panicar");
        assert_eq!(err.code, 500);
        assert!(
            err.message.response.contains("estoqueJson"),
            "a mensagem deve citar a coluna problemática"
        );
    }

    #[test]
    fn json_vazio_deserializa_como_array_vazio() {
        // `json_group_array` devolve a string `'[]'` quando a subquery não encontra
        // linhas; isso precisa virar `Some(vec![])`, não `None`.
        let estoque = parse_association_column::<Estoque>(Some("[]"), "estoqueJson").unwrap();
        assert!(estoque.unwrap().is_empty());
    }

    fn sqlite_mercadoria(
        estoque_json: Option<&str>,
        fabricante_id: i32,
        categoria_id: i32,
    ) -> SQLiteMercadoria {
        SQLiteMercadoria {
            id: 1,
            key: 10,
            descricao: "Roupeiro Alvorada 6 Portas".to_string(),
            fabricante_id,
            categoria_id,
            caracteristicas_json: None,
            estoque_json: estoque_json.map(str::to_string),
            observacoes: None,
            preco_custo: 899.0,
            preco_venda: 1299.9,
            created_at: "2024-01-01T00:00:00.000Z".to_string(),
            updated_at: "2024-01-01T00:00:00.000Z".to_string(),
        }
    }

    fn estoque_json(estoque: i32) -> String {
        json!([{
            "id": 1,
            "estoque": estoque,
            "createdAt": "2024-01-01T00:00:00.000Z",
            "updatedAt": "2024-01-01T00:00:00.000Z",
            "loja": {
                "id": 1,
                "nome": "Timoteo",
                "CNPJ": "20.367.700/0001-26",
                "createdAt": "2024-01-01T00:00:00.000Z",
                "updatedAt": "2024-01-01T00:00:00.000Z"
            }
        }])
        .to_string()
    }

    #[test]
    fn relatorio_formata_precos_com_duas_casas_decimais() {
        let (fabricantes, _) = lookup_maps();
        let relatorio = sqlite_mercadoria(None, 1, 1)
            .into_report(&fabricantes)
            .expect("conversão do relatório não deveria falhar")
            .expect("fabricante presente não deve omitir a mercadoria");

        assert_eq!(relatorio.preco_custo, "899.00");
        assert_eq!(relatorio.preco_venda, "1299.90");

        let payload = serde_json::to_value(&relatorio).unwrap();
        assert_eq!(payload["precoCusto"], "899.00");
        assert_eq!(payload["precoVenda"], "1299.90");
    }

    #[test]
    fn mercadoria_sem_fabricante_com_estoque_positivo_retorna_erro() {
        let (_, categorias) = lookup_maps();
        let estoque = estoque_json(5);
        let row = sqlite_mercadoria(Some(&estoque), 999, 1);

        let err = row
            .into_mercadoria(&HashMap::new(), &categorias)
            .expect_err("estoque positivo não pode ser escondido");
        assert_eq!(err.code, 500);
        assert!(
            err.message.response.contains("estoque positivo")
                && err.message.response.contains("fabricante"),
            "mensagem inesperada: {}",
            err.message.response
        );
    }

    #[test]
    fn mercadoria_sem_fabricante_sem_estoque_positivo_e_omitida() {
        let (_, categorias) = lookup_maps();

        for estoque in [estoque_json(0), estoque_json(-3)] {
            let row = sqlite_mercadoria(Some(&estoque), 999, 1);
            let resultado = row
                .into_mercadoria(&HashMap::new(), &categorias)
                .expect("sem estoque positivo a omissão não deve falhar");
            assert!(resultado.is_none());
        }

        let row = sqlite_mercadoria(None, 999, 1);
        assert!(row
            .into_mercadoria(&HashMap::new(), &categorias)
            .unwrap()
            .is_none());
    }

    #[test]
    fn mercadoria_sem_categoria_com_estoque_positivo_retorna_erro() {
        let (fabricantes, _) = lookup_maps();
        let estoque = estoque_json(1);
        let row = sqlite_mercadoria(Some(&estoque), 1, 999);

        let err = row
            .into_mercadoria(&fabricantes, &HashMap::new())
            .expect_err("categoria ausente com estoque positivo deve falhar");
        assert_eq!(err.code, 500);
        assert!(
            err.message.response.contains("categoria"),
            "mensagem inesperada: {}",
            err.message.response
        );
    }

    /// Payloads capturados da API online (`GET /mercadorias/...`).
    ///
    /// O objetivo é travar o contrato entre a projeção do Sequelize e estas
    /// structs. `Estoque` e `Loja` são deserializadas com todos os campos
    /// obrigatórios, então qualquer `attributes` estreito no
    /// `controllers/Mercadoria.ts` (por exemplo `attributes: ["estoque"]`, que
    /// existiu em `/mercadorias/similar/:key` e `/mercadorias/relatorio`) quebra
    /// aqui com `missing field` — o mesmo erro que chegava ao POS como
    /// "error decoding response body" no `get_body`.
    mod api_online {
        /// `Estoque.estoque` + `Estoque.loja` como o Sequelize devolve com o
        /// include sem `attributes` (o `estoqueInclude` do controller).
        pub const ESTOQUE_JSON: &str = r#"{
            "id": 1,
            "mercadoriaId": 1,
            "lojaId": 1,
            "estoque": 1,
            "createdAt": "2026-04-22T19:45:04.000Z",
            "updatedAt": "2026-04-22T19:45:04.000Z",
            "deletedAt": null,
            "loja": {
                "id": 1,
                "nome": "Timoteo",
                "CNPJ": "20.367.700/0001-26",
                "createdAt": "2026-04-22T19:45:04.000Z",
                "updatedAt": "2026-04-22T19:45:04.000Z",
                "deletedAt": null
            }
        }"#;

        /// O array de `GET /mercadorias/similar/:key` (`Vec<SimilarMerc>`),
        /// com um item.
        pub const SIMILAR_MERCS: &str = r#"[
            {
                "id": 43,
                "key": 10,
                "descricao": "Stainless Steel Water Pitcher",
                "precoVenda": "2742.05",
                "caracteristicas": [],
                "estoque": [__ESTOQUE__]
            }
        ]"#;

        /// Um item de `GET /mercadorias/relatorio` (`MercadoriaReportResponse`).
        /// `ReportEstoque` só declara `loja` e `estoque`, mas a `loja` aninhada
        /// é a struct `Loja` completa.
        pub const RELATORIO_MERC: &str = r#"{
            "id": 1,
            "descricao": "Roupeiro Alvorada 6 Portas",
            "precoCusto": "899.00",
            "precoVenda": "1299.90",
            "caracteristicas": [],
            "fabricante": { "id": 1, "nome": "Bertazzoni" },
            "estoque": [{
                "id": 1,
                "mercadoriaId": 1,
                "lojaId": 1,
                "estoque": 1,
                "createdAt": "2026-04-22T19:45:04.000Z",
                "updatedAt": "2026-04-22T19:45:04.000Z",
                "deletedAt": null,
                "loja": {
                    "id": 1,
                    "nome": "Timoteo",
                    "CNPJ": "20.367.700/0001-26",
                    "createdAt": "2026-04-22T19:45:04.000Z",
                    "updatedAt": "2026-04-22T19:45:04.000Z",
                    "deletedAt": null
                }
            }]
        }"#;

        pub fn com_estoque(payload: &str) -> String {
            payload.replace("__ESTOQUE__", ESTOQUE_JSON)
        }
    }

    #[test]
    fn payload_de_similar_mercs_da_api_deserializa() {
        let payload = api_online::com_estoque(api_online::SIMILAR_MERCS);
        let mercs: Vec<SimilarMerc> = serde_json::from_str(&payload)
            .expect("GET /mercadorias/similar/:key deve desserializar em SimilarMerc");

        assert_eq!(mercs.len(), 1);
        assert_eq!(mercs[0].preco_venda, "2742.05");
        assert_eq!(mercs[0].estoque.len(), 1);
        assert_eq!(mercs[0].estoque[0].estoque, 1);
        assert_eq!(mercs[0].estoque[0].loja.nome, "Timoteo");
        assert_eq!(mercs[0].estoque[0].loja.cnpj, "20.367.700/0001-26");
    }

    #[test]
    fn payload_do_relatorio_da_api_deserializa() {
        let relatorio: MercadoriaReportResponse = serde_json::from_str(api_online::RELATORIO_MERC)
            .expect("GET /mercadorias/relatorio deve desserializar em MercadoriaReportResponse");

        assert_eq!(relatorio.estoque.len(), 1);
        assert_eq!(relatorio.estoque[0].estoque, 1);
        assert_eq!(relatorio.estoque[0].loja.id, 1);
        assert_eq!(relatorio.estoque[0].loja.cnpj, "20.367.700/0001-26");
        assert_eq!(relatorio.fabricante.nome, "Bertazzoni");
    }

    #[test]
    fn payload_da_lista_da_api_deserializa() {
        // `GET /mercadorias` -> `ApiListResponse<Mercadoria>`: mesma projeção
        // `estoqueInclude`, mais `fabricante` e `categoria.grupo` inteiros.
        let payload = format!(
            r#"{{
                "data": [{{
                    "id": 1,
                    "key": 10,
                    "descricao": "Roupeiro Alvorada 6 Portas",
                    "precoCusto": "899.00",
                    "precoVenda": "1299.90",
                    "observacoes": null,
                    "createdAt": "2026-04-22T19:45:04.000Z",
                    "updatedAt": "2026-04-22T19:45:04.000Z",
                    "deletedAt": null,
                    "fabricante": {{
                        "id": 1, "nome": "Bertazzoni",
                        "createdAt": "2026-04-22T19:45:04.000Z",
                        "updatedAt": "2026-04-22T19:45:04.000Z"
                    }},
                    "categoria": {{
                        "id": 1, "nome": "Moveis",
                        "createdAt": "2026-04-22T19:45:04.000Z",
                        "updatedAt": "2026-04-22T19:45:04.000Z",
                        "grupo": {{
                            "id": 1, "nome": "Casa",
                            "createdAt": "2026-04-22T19:45:04.000Z",
                            "updatedAt": "2026-04-22T19:45:04.000Z"
                        }}
                    }},
                    "caracteristicas": [],
                    "estoque": [{}]
                }}],
                "count": 1
            }}"#,
            api_online::ESTOQUE_JSON
        );

        let lista: ApiListResponse<Mercadoria> = serde_json::from_str(&payload)
            .expect("GET /mercadorias deve desserializar em ApiListResponse<Mercadoria>");

        assert_eq!(lista.count, 1);
        let merc = &lista.data[0];
        assert_eq!(merc.estoque[0].loja.nome, "Timoteo");
        assert_eq!(merc.categoria.grupo.nome, "Casa");
        assert_eq!(merc.fabricante.nome, "Bertazzoni");
    }

    #[test]
    fn estoque_estreito_na_api_quebra_a_deserializacao() {
        // A regressão que motivou este teste: `attributes: ["estoque"]` no
        // include de `/mercadorias/similar/:key` omitia `createdAt`/`updatedAt`
        // e da `loja` omitia `CNPJ`/`createdAt`/`updatedAt`.
        let estreito = json!([{
            "id": 43,
            "key": 10,
            "descricao": "Stainless Steel Water Pitcher",
            "precoVenda": "2742.05",
            "caracteristicas": [],
            "estoque": [{ "estoque": 1, "loja": { "id": 1, "nome": "Timoteo" } }],
        }]);

        let err = serde_json::from_value::<Vec<SimilarMerc>>(estreito)
            .expect_err("projeção estreita tem de falhar, senão o teste não protege nada");

        let msg = err.to_string();
        assert!(
            msg.contains("missing field"),
            "o erro esperado é `missing field`, veio: {msg}"
        );
    }
}
