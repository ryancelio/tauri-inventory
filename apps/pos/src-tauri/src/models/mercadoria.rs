use std::collections::HashMap;
use std::sync::Once;

use serde::{Deserialize, Serialize};
use sqlx::prelude::FromRow;

use crate::{
    models::{
        atributo::AtributoTipo,
        categoria::Categoria,
        estoque::Estoque,
        fabricante::Fabricante,
        filters::{
            BaseQuery, DateFilter, EstoqueFilter, JsonFilter, NumberFilter, PrimitiveValue,
            StringFilter,
        },
        loja::Loja,
    },
    ApiResponse, RustApiError,
};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Caracteristicas {
    pub id: i32,
    pub nome: String,
    pub tipo: AtributoTipo,
    pub valor: PrimitiveValue,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Mercadoria {
    pub id: i32,
    pub key: i32,
    pub descricao: String,
    pub fabricante: Fabricante,
    pub categoria: Categoria,
    pub caracteristicas: Option<Vec<Caracteristicas>>,
    /// Estoque por loja, desserializado da coluna JSON `estoqueJson` da
    /// projeção `MERCADORIAS_SELECT`. Substitui as antigas colunas
    /// `estoque02/03/04` de `Mercadorias`.
    pub estoque: Vec<Estoque>,
    pub observacoes: Option<String>,
    pub preco_custo: String,
    pub preco_venda: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct SimilarMerc {
    pub id: i32,
    pub key: i32,
    pub descricao: String,
    /// Estoque por loja. Substitui as antigas colunas `estoque02/03/04`.
    pub estoque: Vec<Estoque>,
    pub preco_venda: String,
    pub caracteristicas: Option<Vec<Caracteristicas>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CaracteristicaCreate {
    pub key: String,   // Atributo ID
    pub value: String, // Caracteristica Value
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MercadoriaCreate {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key: Option<Option<i32>>,
    pub descricao: String,
    pub fabricante_id: i32,
    pub categoria_id: i32,
    /// Estoque por loja, gravado na tabela `Estoques`. Substitui
    /// `estoque02`/`estoque03`/`estoque04`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub estoque: Option<Vec<EstoqueInput>>,
    pub caracteristicas: Option<Vec<CaracteristicaCreate>>,
    pub observacoes: Option<String>,
    pub preco_custo: f64,
    pub preco_venda: f64,
}

/// Uma linha de `Estoques`: o estoque da mercadoria numa loja.
#[derive(Debug, Serialize, Deserialize, Clone, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EstoqueInput {
    pub loja_id: i32,
    pub estoque: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MercadoriaUpdate {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub descricao: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fabricante_id: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub categoria_id: Option<Option<i32>>,
    /// Estoque por loja, gravado na tabela `Estoques`. `None` significa "não
    /// mexer no estoque"; lista vazia significa "sem estoque em nenhuma loja".
    #[serde(skip_serializing_if = "Option::is_none")]
    pub estoque: Option<Vec<EstoqueInput>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub caracteristicas: Option<Option<Vec<CaracteristicaCreate>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub observacoes: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preco_custo: Option<Option<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preco_venda: Option<Option<f64>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct SimilarMercCreate {
    pub preco_custo: Option<f64>,
    pub preco_venda: Option<f64>,
    pub caracteristicas: Option<Vec<CaracteristicaCreate>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct PartialMercDB {
    pub id: Option<i32>,
    pub key: Option<i32>,
    pub descricao: Option<String>,
    pub fabricante_id: Option<i32>,
    pub categoria_id: Option<i32>,
    pub caracteristicas: Option<Vec<Caracteristicas>>,
    pub observacoes: Option<String>,
    pub preco_custo: Option<f64>,
    pub preco_venda: Option<f64>,
    pub created_at: Option<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MercadoriaInternalFilter {
    pub id: Option<NumberFilter>,
    pub key: Option<NumberFilter>,
    pub descricao: Option<StringFilter>,
    pub fabricante_id: Option<NumberFilter>,
    pub categoria_id: Option<NumberFilter>,
    pub grupo_id: Option<NumberFilter>,
    /// Estoque por loja: chave = `Lojas.id`, valor = filtro numérico aplicado
    /// a `Estoques.estoque` naquela loja.
    ///
    /// Substitui os antigos campos fixos `estoque02`/`estoque03`/`estoque04`.
    /// Lojas são ANDed: `{"1": {gt: 0}, "2": {gt: 0}}` = estoque positivo na
    /// loja 1 **e** na 2.
    pub estoque: Option<EstoqueFilter>,
    /// Filtro sobre o **estoque total** (soma de `Estoques.estoque` em todas as
    /// lojas não apagadas), o espelho de `getEstoqueTotal` no front-end.
    ///
    /// Fora de `estoque` de propósito: as chaves daquele mapa são ids de loja
    /// validados como dígitos, e chave inválida é descartada em silêncio — um
    /// pseudo-computado ali viraria um filtro que discretamente não faz nada.
    /// Mercadoria sem linha em `Estoques` tem total 0.
    pub estoque_total: Option<NumberFilter>,
    pub caracteristicas: Option<JsonFilter>,
    pub observacoes: Option<StringFilter>,
    pub preco_custo: Option<NumberFilter>,
    pub preco_venda: Option<NumberFilter>,
    pub created_at: Option<DateFilter>,
    pub updated_at: Option<DateFilter>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSimMercIdPayload {
    pub mercadoria: SimilarMercCreate,
    pub selected_ids: Vec<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MercadoriaReportResponse {
    pub id: i32,
    pub descricao: String,
    /// Um item por loja com estoque cadastrado. Substitui `estoque02/03/04`.
    pub estoque: Vec<ReportEstoque>,
    pub preco_custo: String,
    pub preco_venda: String,
    pub fabricante: MercReportFabricante,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MercReportFabricante {
    pub id: i32,
    pub nome: String,
}

/// Uma linha de `Estoques` no relatório: o estoque da mercadoria numa loja.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportEstoque {
    pub loja: Loja,
    pub estoque: i32,
}

pub type MercadoriaFilter = BaseQuery<MercadoriaInternalFilter>;

#[derive(Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct MercadoriaKeyListing {
    pub id: i32,
    pub key: i32,
    pub descricao: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default, FromRow)]
#[serde(rename_all = "camelCase")]
#[sqlx(rename_all = "camelCase")]
pub struct MercadoriaSimple {
    pub id: i32,
    pub descricao: String,
}

/// Formata um valor numérico no mesmo formato de duas casas que a API online
/// devolve (ex.: `899.00`). Usar em todas as conversões evita que endpoints
/// offline divirjam no formato de `precoCusto`/`precoVenda`.
pub fn format_preco(valor: f64) -> String {
    format!("{valor:.2}")
}

fn avisar_associacao_ausente_uma_vez(mercadoria_id: i32, campo: &str) {
    static AVISO: Once = Once::new();
    AVISO.call_once(|| {
        eprintln!(
            "Mercadoria {mercadoria_id} sem {campo} associado no banco offline; \
             será omitida quando não houver estoque positivo."
        );
    });
}

/// Linha da projeção `MERCADORIAS_SELECT` no SQLite local.
///
/// As colunas `caracteristicasJson` e `estoqueJson` são as associações
/// serializadas em JSON pela projeção; [`Self::into_mercadoria`] e
/// [`Self::into_report`] desserializam-nas de volta para os tipos da API.
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
#[serde(rename_all = "camelCase")]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteMercadoria {
    pub id: i32,
    pub key: i32,
    pub descricao: String,
    pub fabricante_id: i32,
    pub categoria_id: i32,
    pub caracteristicas_json: Option<String>,
    pub estoque_json: Option<String>,
    pub observacoes: Option<String>,
    pub preco_custo: f64,
    pub preco_venda: f64,
    pub created_at: String,
    pub updated_at: String,
}

/// Desserializa uma das colunas JSON produzidas por `MERCADORIAS_SELECT`.
///
/// `None` significa que a coluna não veio na linha (ex.: consultas que não usam a
/// projeção completa); nesse caso devolvemos `None` e o chamador aplica o
/// fallback `vec![]`, igual ao `[]` que o Sequelize devolve para uma associação
/// sem registros.
pub(crate) fn parse_association_column<T: for<'de> Deserialize<'de>>(
    raw: Option<&str>,
    column: &str,
) -> Result<Option<Vec<T>>, RustApiError> {
    let Some(json) = raw else {
        return Ok(None);
    };

    serde_json::from_str(json)
        .map(Some)
        .map_err(|e| RustApiError {
            code: 500,
            message: ApiResponse {
                response: format!("Erro interno ao desserializar a coluna {column}: {e}"),
                code: None,
                conflito: None,
            },
        })
}

impl SQLiteMercadoria {
    /// Converte a linha para o payload da API.
    ///
    /// No banco online `fabricanteId`/`categoriaId` são obrigatórios, então
    /// uma associação faltando indica backup corrompido. Nesse caso:
    /// - se a mercadoria tem estoque positivo em qualquer loja, retorna erro
    ///   para não esconder estoque real;
    /// - caso contrário, omite a mercadoria (`Ok(None)`).
    pub fn into_mercadoria(
        self,
        fabricantes: &HashMap<i32, Fabricante>,
        categorias: &HashMap<i32, Categoria>,
    ) -> Result<Option<Mercadoria>, RustApiError> {
        let caracteristicas = parse_association_column::<Caracteristicas>(
            self.caracteristicas_json.as_deref(),
            "caracteristicasJson",
        )?;
        let estoque =
            parse_association_column::<Estoque>(self.estoque_json.as_deref(), "estoqueJson")?
                .unwrap_or_default();

        let Some(fabricante) = fabricantes.get(&self.fabricante_id) else {
            self.omitir_ou_errar_associacao("fabricante", &estoque)?;
            return Ok(None);
        };
        let Some(categoria) = categorias.get(&self.categoria_id) else {
            self.omitir_ou_errar_associacao("categoria", &estoque)?;
            return Ok(None);
        };

        Ok(Some(self.montar_mercadoria(
            fabricante.clone(),
            categoria.clone(),
            caracteristicas,
            estoque,
        )))
    }

    /// Igual a [`Self::into_mercadoria`], mas com fabricante/categoria já
    /// resolvidos (usado pelo endpoint de mercadoria única).
    pub fn into_mercadoria_com(
        self,
        fabricante: Fabricante,
        categoria: Categoria,
    ) -> Result<Mercadoria, RustApiError> {
        let caracteristicas = parse_association_column::<Caracteristicas>(
            self.caracteristicas_json.as_deref(),
            "caracteristicasJson",
        )?;
        let estoque =
            parse_association_column::<Estoque>(self.estoque_json.as_deref(), "estoqueJson")?
                .unwrap_or_default();

        Ok(self.montar_mercadoria(fabricante, categoria, caracteristicas, estoque))
    }

    pub fn into_report(
        self,
        fabricantes: &HashMap<i32, Fabricante>,
    ) -> Result<Option<MercadoriaReportResponse>, RustApiError> {
        let estoque =
            parse_association_column::<Estoque>(self.estoque_json.as_deref(), "estoqueJson")?
                .unwrap_or_default();

        let Some(fabricante) = fabricantes.get(&self.fabricante_id) else {
            self.omitir_ou_errar_associacao("fabricante", &estoque)?;
            return Ok(None);
        };

        Ok(Some(MercadoriaReportResponse {
            id: self.id,
            descricao: self.descricao,
            // Um item por loja, no mesmo formato de `MercadoriaReport.estoque`
            // que o endpoint online devolve via `include: [{association:"estoque"}]`.
            estoque: estoque
                .into_iter()
                .map(|e| ReportEstoque {
                    loja: e.loja,
                    estoque: e.estoque,
                })
                .collect(),
            preco_custo: format_preco(self.preco_custo),
            preco_venda: format_preco(self.preco_venda),
            fabricante: fabricante.clone().into(),
        }))
    }

    fn montar_mercadoria(
        self,
        fabricante: Fabricante,
        categoria: Categoria,
        caracteristicas: Option<Vec<Caracteristicas>>,
        estoque: Vec<Estoque>,
    ) -> Mercadoria {
        Mercadoria {
            id: self.id,
            key: self.key,
            descricao: self.descricao,
            fabricante,
            categoria,
            caracteristicas,
            estoque,
            observacoes: self.observacoes,
            preco_custo: format_preco(self.preco_custo),
            preco_venda: format_preco(self.preco_venda),
            created_at: self.created_at,
            updated_at: self.updated_at,
        }
    }

    fn omitir_ou_errar_associacao(
        &self,
        campo: &str,
        estoque: &[Estoque],
    ) -> Result<(), RustApiError> {
        avisar_associacao_ausente_uma_vez(self.id, campo);
        if estoque.iter().any(|e| e.estoque > 0) {
            return Err(RustApiError::from_str(&format!(
                "Mercadoria {} possui estoque positivo, mas o {} não foi encontrado no banco offline.",
                self.id, campo
            )));
        }
        Ok(())
    }
}

/// Linha da consulta de mercadorias similares no SQLite local.
#[derive(Debug, Serialize, Deserialize, Clone, Default, FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteSimilarMerc {
    pub id: i32,
    pub key: i32,
    pub descricao: String,
    caracteristicas_json: Option<String>,
    estoque_json: Option<String>,
    pub preco_venda: f64,
}

impl SQLiteSimilarMerc {
    pub fn into_mercadoria(self) -> Result<SimilarMerc, RustApiError> {
        let caracteristicas = parse_association_column::<Caracteristicas>(
            self.caracteristicas_json.as_deref(),
            "caracteristicasJson",
        )?;
        let estoque =
            parse_association_column::<Estoque>(self.estoque_json.as_deref(), "estoqueJson")?
                .unwrap_or_default();

        Ok(SimilarMerc {
            id: self.id,
            key: self.key,
            descricao: self.descricao,
            estoque,
            caracteristicas,
            preco_venda: format_preco(self.preco_venda),
        })
    }
}
