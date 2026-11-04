import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { EstoqueFilter, MercadoriaFilter } from "@tauri-inventory/types";
import {
  getAtributos,
  getFabricantes,
  getGrupos,
  getLojas,
  getMercadoriaByKey,
  getMercadorias,
} from "../../../../api/apiHelper";
import {
  Await,
  useLoaderData,
  useSearchParams,
  useAsyncError,
  useNavigate,
  LoaderFunctionArgs,
} from "react-router";
import { Loader2, TriangleAlert } from "lucide-react";
import { AppError } from "../../Errors/AppError";
import MercListForm from "./TableInternalComp/MercListForm";
import qs from "qs";
import MercadoriasListSkeleton from "../MercadoriaEdit/Skeleton/MercadoriaListSkeleton";
import { userContext } from "../../../../context/contexts";
import {
  getApiUrl,
  getIsOfflineModeActive,
} from "../../../../backend/backendHelper";
import { useToast } from "../../../../context/Toast/ToastContext";
import MercadoriaListVirtual from "./MercadoriaListVirtual";
import { MercadoriaReport } from "../../../../Reports/MercadoriaReport";
import { AnimatePresence } from "motion/react";
import FormDrawer from "./TableInternalComp/FormDrawer";
import {
  ESTOQUE_MIN_KEY,
  ESTOQUE_POSITIVO_KEY,
  estoqueDefaultsFromParams,
  formSignature,
  preserveTableState,
} from "./mercFilterParams";

/**
 * Coleta, das chaves da query, o filtro de estoque por loja.
 *
 * Só as lojas presentes entram no mapa — `MercadoriaInternalFilter` trata loja
 * ausente como "não filtrar por essa loja", então o mapa vazio significa
 * "sem filtro de estoque".
 *
 * Duas origens, com a numérica vencendo a booleana quando as duas vêm
 * preenchidas:
 *
 * - `estoque<id>Positivo=on` → `{ gt: 0 }` (checkbox "tem estoque");
 * - `estoque<id>Min=<n>` → `{ gte: n }` ("mín. n unidades").
 */
function parseEstoqueFilter(
  parsedQuery: Record<string, unknown>,
): EstoqueFilter {
  const estoque: EstoqueFilter = {};

  for (const [key, value] of Object.entries(parsedQuery)) {
    const match = ESTOQUE_POSITIVO_KEY.exec(key);
    if (!match) continue;
    // Checkbox marcado serializa como "on"; desmarcado não chega na query.
    if (value !== "on") continue;

    estoque[match[1]] = { gt: 0 };
  }

  // Segunda passada: o "mín." sobrescreve o checkbox da mesma loja, porque
  // `{ gte: n }` (n ≥ 1) já implica estoque positivo e diz mais.
  for (const [key, value] of Object.entries(parsedQuery)) {
    const match = ESTOQUE_MIN_KEY.exec(key);
    if (!match) continue;

    const quantidade = Number(value);
    // Vazio/não-numérico/não-positivo não filtra — `{ gte: 0 }` casaria com
    // tudo e só poluiria a query.
    if (!Number.isFinite(quantidade) || quantidade <= 0) continue;

    estoque[match[1]] = { gte: quantidade };
  }

  return estoque;
}

function paramsToMercFilter(parsedQuery: any): MercadoriaFilter {
  const descricao = parsedQuery.descricao
    ? String(parsedQuery.descricao)
    : undefined;
  const key = Number(parsedQuery.key) || undefined;
  const fabricanteId = Number(parsedQuery.fabricanteId) || undefined;
  const categoriaId = Number(parsedQuery.categoriaId) || undefined;
  const grupoId = Number(parsedQuery.grupoId) || undefined;
  const exato = parsedQuery.exato || undefined;

  const descricaoFilter =
    exato === "on" ? { eq: descricao } : { contains: descricao };

  // Os checkboxes de estoque são gerados dinamicamente por
  // `EstoqueCheckboxGroup` com o nome `estoque{lojaId}Positivo`. Como o número
  // de lojas é variável, os filtros são descobertos varrendo as chaves da
  // query em vez de ler três campos hardcoded (`estoque02`/`03`/`04`).
  const estoque = parseEstoqueFilter(parsedQuery);

  const observacoes = parsedQuery.observacoes
    ? String(parsedQuery.observacoes)
    : undefined;

  let caracteristicas = parsedQuery.caracteristicas || {};

  // const estoquePositivo = parsedQuery.estoquePositivo === "on";

  const limit = parsedQuery.limit ? Number(parsedQuery.limit) : 50;
  const page = parsedQuery.page ? Number(parsedQuery.page) : 1;

  const id = Number(parsedQuery.id) || undefined;

  // Filtro sobre o estoque **total** (soma em todas as lojas), vindo do campo
  // "total" de `EstoqueCheckboxGroup`. `Number(undefined)` vira `NaN` e é
  // descartado abaixo, então query sem o campo = sem filtro.
  const estoqueTotalGte = Number(parsedQuery.estoqueTotalMin);
  const estoqueTotal =
    Number.isFinite(estoqueTotalGte) && estoqueTotalGte > 0
      ? { gte: estoqueTotalGte }
      : undefined;

  // Ordenação vem da URL, não do formulário: é controlada pelo cabeçalho da
  // tabela (`sortBy=estoqueTotal` ou `sortBy=estoque.<lojaId>`). O backend
  // ignora chave desconhecida, então só repassamos o valor cru.
  const sortBy = parsedQuery.sortBy ? String(parsedQuery.sortBy) : undefined;
  const sortOrder =
    parsedQuery.sortOrder === "ASC" || parsedQuery.sortOrder === "DESC"
      ? parsedQuery.sortOrder
      : undefined;

  return {
    filter: {
      id: { eq: id },
      key: { eq: key },
      descricao: descricaoFilter,
      fabricanteId: { eq: fabricanteId },
      categoriaId: { eq: categoriaId },
      grupoId: { eq: grupoId },
      estoque,
      estoqueTotal,
      observacoes: { contains: observacoes },
      precoCusto: {},
      precoVenda: {},
      caracteristicas,
    },
    limit,
    page,
    sortBy,
    sortOrder,
  } as MercadoriaFilter;
}

export const ErrorBoundary = AppError;

/** Payload do `loader` abaixo, para componentes que consomem via `useLoaderData`. */
export type MercPageLoaderData = Awaited<ReturnType<typeof loader>>;

// Cache em memória para evitar requisições redundantes de dados auxiliares
// let cachedFabricantes: IFabricante[] | null = null;
// let cachedGrupos: IGrupo[] | null = null;
// let cachedAtributos: any[] | null = null;

export const HydrateFallback = () => {
  return (
    <div className="grid size-full place-items-center">
      <Loader2 />
    </div>
  );
};

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
  try {
    const url = new URL(request.url);

    const parsedQuery = qs.parse(url.search, {
      ignoreQueryPrefix: true,
      parseArrays: false,
      decoder(str, defaultDecoder, charset) {
        const num = Number(str);
        if (!isNaN(num) && str.trim() !== "") {
          return num;
        }
        if (str === "true") return true;
        if (str === "false") return false;
        return defaultDecoder(str, defaultDecoder, charset);
      },
    });

    const filter = paramsToMercFilter(parsedQuery);
    console.log(JSON.stringify(filter));
    const mercadorias = getMercadorias(filter);
    const usuario = context.get(userContext);

    if (!usuario) {
      throw new Error("Usuario deve estar logado.");
    }
    const [isOfflineMode, fabricantes, grupos, atributos, apiUrl, lojas] = await Promise.all(
      [
        getIsOfflineModeActive(),
        getFabricantes(),
        getGrupos(),
        getAtributos(),
        getApiUrl(),
        getLojas(),
      ]
    );

    // Só quando o filtro `key` está na URL: serve para o drawer exibir a
    // descrição em vez do número. Best-effort — se falhar (offline, key
    // removida), a UI cai no fallback com o próprio número.
    const keyQuery = Number(parsedQuery.key);
    const keyMercadoria =
      Number.isInteger(keyQuery) && keyQuery > 0
        ? await getMercadoriaByKey(keyQuery).catch(() => null)
        : null;

    return {
      mercadorias,
      usuario,
      fabricantes,
      apiUrl,
      grupos,
      atributos,
      isOfflineMode,
      filter,
      lojas,
      keyMercadoria,
    };
  } catch (e: any) {
    // Verifica se o erro possui a estrutura específica retornada pelo Rust
    if (e?.code && e?.message?.response) {
      throw new Response(e.message.response, { status: e.code });
    }

    // Tratamento de fallback para erros inesperados
    const errorMessage =
      e instanceof Error
        ? e.message
        : "Erro inesperado ao carregar as mercadorias";
    throw new Response(errorMessage, { status: 500 });
  }
};

function MercadoriasError() {
  const error = useAsyncError() as any;
  const navigate = useNavigate();

  const errorMessage =
    error?.message?.response ||
    error?.message ||
    error?.data ||
    "Ocorreu um erro inesperado ao carregar as mercadorias. Verifique sua conexão com o servidor.";

  return (
    <div className="flex h-full grow flex-col items-center justify-center rounded-t-xl border-x border-t border-slate-200 bg-white p-8 text-center shadow-sm">
      <div className="mb-4 rounded-full bg-red-50 p-4 text-red-500">
        <TriangleAlert size={48} strokeWidth={1.5} />
      </div>
      <h2 className="mb-2 text-xl font-bold text-slate-800">
        Falha ao carregar mercadorias
      </h2>
      <p className="mb-6 max-w-md text-slate-500">{errorMessage}</p>
      <button
        onClick={() => navigate("/mercadorias")}
        className="rounded-xl bg-blue-600 px-6 py-2.5 font-medium text-white transition-all hover:bg-blue-700 active:bg-blue-800"
      >
        Tentar Novamente
      </button>
    </div>
  );
}

export function Component() {
  const {
    mercadorias,
    usuario,
    filter,
    atributos,
    grupos,
    lojas,
    keyMercadoria,
  } = useLoaderData<typeof loader>();

  const [searchParams, setSearchParams] = useSearchParams();
  const [reportOpen, setReportOpen] = useState(false);
  // Versão do subtree do formulário. Incrementada sempre que os inputs
  // precisam ser re-semeados a partir da URL (sync externo ou "Remover
  // filtros"). Como os inputs são não-controlados, remontar é o que aplica os
  // novos `defaultValue`/`defaultChecked` sem controlá-los pela URL — controlar
  // pela URL faria o valor só aparecer depois do loader, causando o delay.
  const [formVersion, setFormVersion] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Os filtros de características vivem fora do <form> (drawer). Semear o ref
  // com o que veio da URL evita que um submit de outro campo os apague.
  const caracteristicasRef = useRef<any>(filter.filter?.caracteristicas ?? {});

  // `submitForm` roda dentro de um timeout, quando o `searchParams` do render
  // já pode estar desatualizado. O ref mantém a ordenação atual acessível.
  const searchParamsRef = useRef(searchParams);
  useEffect(() => {
    searchParamsRef.current = searchParams;
  }, [searchParams]);

  // Última query que o próprio formulário escreveu. Se a URL mudar para algo
  // diferente disso, a mudança veio de fora e os inputs precisam acompanhar.
  const lastWrittenSignature = useRef(formSignature(searchParams));

  const estoqueDefaults = useMemo(
    () => estoqueDefaultsFromParams(searchParams),
    [searchParams],
  );

  const bumpFormVersion = useCallback(() => {
    setFormVersion((version) => version + 1);
  }, []);

  const cancelPendingSubmit = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  // Não deixar um submit agendado disparar depois que a rota sair.
  useEffect(() => () => cancelPendingSubmit(), [cancelPendingSubmit]);

  const writeParams = useCallback(
    (params: URLSearchParams) => {
      lastWrittenSignature.current = formSignature(params);
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  /**
   * URL -> inputs. Só roda quando o filtro mudou por fora do formulário:
   * submits feitos aqui já atualizaram `lastWrittenSignature` e são ignorados,
   * assim como mudanças de ordenação/paginação.
   */
  useEffect(() => {
    const incoming = formSignature(searchParams);
    if (incoming === lastWrittenSignature.current) return;

    // Uma navegação externa vence uma edição ainda não submetida.
    cancelPendingSubmit();
    lastWrittenSignature.current = incoming;
    caracteristicasRef.current = filter.filter?.caracteristicas ?? {};
    bumpFormVersion();
  }, [searchParams, filter, cancelPendingSubmit, bumpFormVersion]);

  const submitForm = useCallback(
    (delay = 500) => {
      cancelPendingSubmit();
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null;
        if (!formRef.current) return;
        const formData = new FormData(formRef.current);
        const data = Object.fromEntries(formData.entries());

        for (const [key, value] of Object.entries(data)) {
          if (value === "") {
            delete data[key];
          }
        }

        if (Object.keys(caracteristicasRef.current).length > 0) {
          data.caracteristicas = caracteristicasRef.current;
        }

        const queryString = qs.stringify(data, {
          arrayFormat: "brackets",
          skipNulls: true,
        });

        // Ordenação e tamanho de página não vêm do formulário — são estado da
        // tabela — e o `queryString` é reconstruído do zero a cada submit. Sem
        // reinjetar aqui, todo filtro enviado apagaria esse estado.
        const params = new URLSearchParams(queryString);
        preserveTableState(params, searchParamsRef.current);

        writeParams(params);
      }, delay);
    },
    [cancelPendingSubmit, writeParams],
  );

  /**
   * "Remover filtros": limpa o form e preserva o estado da tabela (ordenação e
   * tamanho da página).
   *
   * Não atualiza `lastWrittenSignature` de propósito — assim o efeito de sync
   * trata a navegação como externa e remonta os inputs com os defaults vazios
   * (o `reset()` sozinho não limpa o estado interno dos dropdowns).
   */
  const cleanFilters = useCallback(() => {
    cancelPendingSubmit();
    formRef.current?.reset();
    caracteristicasRef.current = {};

    // A ordenação é estado da tabela, não um filtro: limpando tudo, o próximo
    // clique de cabeçalho voltaria a "do zero". O tamanho da página também é
    // preservado para o "Remover filtros" não trocar 100 por 50.
    const params = new URLSearchParams();
    preserveTableState(params, searchParamsRef.current);

    setSearchParams(params, { replace: true });
  }, [cancelPendingSubmit, setSearchParams]);

  const toaster = useToast();

  useEffect(() => {
    // TOAST INFO
    const msg = searchParams.get("msg");
    if (!msg) return;

    toaster.toast({
      title: "Deletar Mercadoria",
      message: msg,
      type: "success",
    });

    // Não mutar o `searchParams` do render: criar uma cópia evita navegações
    // extras e mantém o objeto da location intacto.
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("msg");
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams]);

  return (
    <>
      <AnimatePresence>
        {reportOpen && (
          <MercadoriaReport
            onClose={() => setReportOpen(false)}
            filter={filter}
          />
        )}
      </AnimatePresence>
      {/* Drawer */}
      {/* <AnimatePresence mode="wait"> */}
      {/* {isDrawerOpen && ( */}
      <FormDrawer
        formVersion={formVersion}
        atributos={atributos}
        caracteristicasRef={caracteristicasRef}
        grupos={grupos}
        isDrawerOpen={isDrawerOpen}
        setIsDrawerOpen={setIsDrawerOpen}
        lojas={lojas}
        estoqueDefaults={estoqueDefaults}
        initialCaracteristicas={filter.filter?.caracteristicas}
        submitForm={submitForm}
        keyMercadoria={keyMercadoria}
      />
      {/* )} */}
      {/* </AnimatePresence> */}
      <div className="h-full w-full bg-slate-50/80 p-4 sm:p-6 lg:p-8 lg:py-1.5">
        <div className="flex h-full w-full flex-col overflow-hidden">
          {/* Header */}
          <div className="z-40 shrink-0">
            <MercListForm
              key={formVersion}
              openReportModal={() => setReportOpen(true)}
              formRef={formRef}
              openDrawer={() => setIsDrawerOpen(true)}
              cleanFilters={cleanFilters}
              submitForm={submitForm}
            />
          </div>
          <Suspense fallback={<MercadoriasListSkeleton />}>
            <Await resolve={mercadorias} errorElement={<MercadoriasError />}>
              {(resolvedMercadorias) => (
                <MercadoriaListVirtual
                  resolvedMercadorias={resolvedMercadorias}
                  usuario={usuario}
                  lojas={lojas}
                />
              )}
            </Await>
          </Suspense>
        </div>
      </div>
    </>
  );
}
