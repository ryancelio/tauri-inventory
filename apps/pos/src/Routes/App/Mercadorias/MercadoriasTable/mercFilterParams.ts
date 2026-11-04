/**
 * Helpers para manter o formulário de filtros de mercadorias e a URL em sincronia.
 *
 * A URL é a fonte da verdade da *consulta*, mas não dos widgets: os inputs são
 * não-controlados e só são re-semeados a partir da URL quando ela muda por fora
 * do formulário. `formSignature` é o que permite à página diferenciar os dois
 * casos (submit próprio vs. voltar/avançar, link, "Remover filtros").
 */

/**
 * Parâmetros que pertencem à tabela, não ao formulário de filtros. Mudanças
 * neles (ordenar, paginar) não podem re-semear o formulário, senão um clique de
 * ordenação apagaria uma edição que ainda está sendo digitada.
 */
const NON_FORM_KEYS = new Set(["sortBy", "sortOrder", "page", "limit", "msg"]);

/** Estado da tabela que deve sobreviver a um submit do formulário de filtros. */
const TABLE_STATE_KEYS = ["sortBy", "sortOrder", "limit"] as const;

/** Copia ordenação e tamanho de página de `source` para `target`. */
export function preserveTableState(
  target: URLSearchParams,
  source: URLSearchParams,
): void {
  for (const key of TABLE_STATE_KEYS) {
    const value = source.get(key);
    if (value) target.set(key, value);
  }
}

/** Retrato da URL independente da ordem dos parâmetros. */
export function formSignature(searchParams: URLSearchParams): string {
  return [...searchParams.entries()]
    .filter(([key]) => !NON_FORM_KEYS.has(key))
    .sort(([keyA, valueA], [keyB, valueB]) =>
      keyA === keyB ? valueA.localeCompare(valueB) : keyA.localeCompare(keyB),
    )
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

export const ESTOQUE_POSITIVO_KEY = /^estoque(\d+)Positivo$/;
export const ESTOQUE_MIN_KEY = /^estoque(\d+)Min$/;

export type EstoqueFormDefaults = {
  positivo: Record<string, boolean>;
  min: Record<string, string>;
  totalMin: string;
};

/** Lê os inputs de estoque do drawer de volta a partir da URL. */
export function estoqueDefaultsFromParams(
  searchParams: URLSearchParams,
): EstoqueFormDefaults {
  const defaults: EstoqueFormDefaults = {
    positivo: {},
    min: {},
    totalMin: searchParams.get("estoqueTotalMin") ?? "",
  };

  for (const [key, value] of searchParams.entries()) {
    const positivo = ESTOQUE_POSITIVO_KEY.exec(key);
    if (positivo) {
      // Checkbox marcado serializa como "on"; desmarcado não chega na query.
      defaults.positivo[positivo[1]] = value === "on";
      continue;
    }

    const min = ESTOQUE_MIN_KEY.exec(key);
    if (min) defaults.min[min[1]] = value;
  }

  return defaults;
}
