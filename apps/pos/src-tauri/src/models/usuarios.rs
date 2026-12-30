use serde::{Deserialize, Serialize};

use crate::{models::loja::Loja, ApiResponse, RustApiError};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Funcao {
    Vendedor,
    Gerente,
    Admin,
}
impl TryFrom<&str> for Funcao {
    type Error = RustApiError;

    fn try_from(value: &str) -> Result<Self, Self::Error> {
        match value {
            "vendedor" => Ok(Funcao::Vendedor),
            "gerente" => Ok(Funcao::Gerente),
            "admin" => Ok(Funcao::Admin),
            _ => {
                println!("Erro ao converter a funcao do usuario: {value}");
                Err(RustApiError {
                    code: 500,
                    message: ApiResponse {
                        response: "Erro interno, contate um administrador!".to_string(),
                        code: None,
                        conflito: None,
                    },
                })
            }
        }
    }
}

#[derive(Deserialize, Serialize, Clone, Debug)]
pub struct LoggedUser {
    pub id: i32,
    pub nome: String,
    /// Login name, used to pre-fill the re-authentication modal.
    /// Defaulted for backward/partial payload compatibility (e.g. older audit-log includes).
    #[serde(default)]
    pub usuario: String,
    pub funcao: Funcao,
    pub local: Loja,
}

/// Response from `/login` and `/refresh`.
///
/// `expires_at` is the expiry of the current access token; `session_expires_at`
/// is the absolute 8 hour limit. Both are Unix epoch milliseconds.
#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    pub token: String,
    pub user: LoggedUser,
    pub expires_at: i64,
    pub session_expires_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UsuarioListing {
    pub id: i32,
    pub nome: String,
    pub funcao: Funcao,
    pub local: Loja,
    pub usuario: String,
    pub ativo: bool,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct LoginPayload {
    pub usuario: String,
    pub senha: String,
}

/// Filtros de `get_usuarios`.
///
/// `local_id` substitui o antigo `local: Option<String>` ("02"/"03"/"04"): a
/// coluna agora é `Usuarios.lojaId` e a loja é uma entidade, não um código.
/// `ativo` substitui `active`, que nunca existiu no model.
#[derive(Serialize, Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct UsuarioListFilter {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub local_id: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ativo: Option<bool>,
}

/// Payload de criação enviado para a API.
///
/// `lojaId` substitui a antiga string `local` ("02"/"03"/"04"): a loja é uma
/// entidade (`ILoja`) e a coluna é `Usuarios.lojaId`. É o mesmo nome que
/// `createUsuarioSchema` em `packages/types/database/Usuario.ts` exige — se
/// divergir, o `safeParse` do servidor responde 400 antes do `Usuario.create`.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CriarUsuarioPayload {
    pub nome: String,
    pub usuario: String,
    pub senha: String,
    pub loja_id: i32,
    pub funcao: String,
}

/*
    #[serde(skip_serializing_if = "Option::is_none")]
    None = undefined
    Some(None) = null
    Some(val) = val
*/
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateUsuarioPayload {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nome: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub usuario: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub senha: Option<Option<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub loja_id: Option<Option<i32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub funcao: Option<Option<Funcao>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ativo: Option<Option<bool>>,
}

/// Loja devolvida quando `lojaId` não resolve (ponteiro pendurado para uma loja
/// que não está no banco local).
///
/// `local` é `Loja` e não `Option<Loja>` em `LoggedUser`/`UsuarioListing`
/// porque o app consome `user.local.id` direto. Um placeholder degrada a tela
/// ("Loja desconhecida"); propagar o erro derrubaria o login inteiro e a
/// listagem de usuários por causa de um registro órfão.
pub(crate) fn loja_desconhecida() -> Loja {
    Loja {
        id: 0,
        nome: "Loja desconhecida".to_string(),
        cnpj: String::new(),
        created_at: String::new(),
        updated_at: String::new(),
    }
}

/// Desserializa a coluna `localJson` de `USUARIOS_SELECT`.
///
/// Diferente das colunas JSON de `models::mercadoria` (que são listas e
/// devolvem `Option` para o chamador aplicar `vec![]`), aqui a ausência é
/// absorvida pelo placeholder de [`loja_desconhecida`] para manter a assinatura
/// `local()` sem `Result`.
fn parse_local(raw: Option<&str>) -> Loja {
    let Some(json) = raw else {
        return loja_desconhecida();
    };

    // `json_object` com coluna TEXT devolve a JSON string; uma coluna
    // inteiramente NULL chega aqui como NULL e cai no placeholder.
    match serde_json::from_str::<Loja>(json) {
        Ok(loja) => loja,
        Err(e) => {
            println!("Erro ao ler a coluna localJson do usuario: {e}");
            loja_desconhecida()
        }
    }
}

/// Linha da projeção `USUARIOS_SELECT` usada no login e nos logs.
#[derive(Debug, serde::Deserialize, serde::Serialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteLoggedUser {
    pub id: i32,
    pub nome: String,
    pub usuario: String,
    pub funcao: String,
    pub local_json: Option<String>,
}

/// Linha da projeção `USUARIOS_SELECT` usada na listagem de usuários.
#[derive(Debug, serde::Deserialize, serde::Serialize, sqlx::FromRow)]
#[sqlx(rename_all = "camelCase")]
pub struct SQLiteUsuarioListing {
    pub id: i32,
    pub nome: String,
    pub funcao: String,
    pub local_json: Option<String>,
    pub usuario: String,
    pub ativo: bool,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

impl SQLiteLoggedUser {
    /// A coluna `funcao` é TEXT no SQLite (o enum do MySQL não implementa
    /// `sqlx::Type`), então a conversão para `Funcao` é explícita.
    pub fn parse_funcao(&self) -> Result<Funcao, RustApiError> {
        Funcao::try_from(self.funcao.as_str())
    }

    pub fn local(&self) -> Loja {
        parse_local(self.local_json.as_deref())
    }
}

impl SQLiteUsuarioListing {
    pub fn parse_funcao(&self) -> Result<Funcao, RustApiError> {
        Funcao::try_from(self.funcao.as_str())
    }

    pub fn local(&self) -> Loja {
        parse_local(self.local_json.as_deref())
    }
}

impl TryFrom<SQLiteLoggedUser> for LoggedUser {
    type Error = RustApiError;

    fn try_from(value: SQLiteLoggedUser) -> Result<Self, Self::Error> {
        // `funcao`/`local` são resolvidos antes de mover `nome`/`usuario`, para
        // não usar `value` depois de um move parcial.
        let funcao = value.parse_funcao()?;
        let local = value.local();

        Ok(LoggedUser {
            id: value.id,
            nome: value.nome,
            usuario: value.usuario,
            funcao,
            local,
        })
    }
}

impl TryFrom<SQLiteUsuarioListing> for UsuarioListing {
    type Error = RustApiError;

    fn try_from(value: SQLiteUsuarioListing) -> Result<Self, Self::Error> {
        let funcao = value.parse_funcao()?;
        let local = value.local();

        Ok(UsuarioListing {
            id: value.id,
            nome: value.nome,
            funcao,
            local,
            ativo: value.ativo,
            usuario: value.usuario,
            created_at: value.created_at,
            updated_at: value.updated_at,
            deleted_at: value.deleted_at,
        })
    }
}
