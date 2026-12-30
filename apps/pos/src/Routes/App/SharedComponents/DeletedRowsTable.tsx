import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { RestoreButton } from "./RestoreButton";

export interface DeletedRow {
  id: number;
  nome: string;
  deletedAt?: string | null;
  /** Contexto extra (ex.: grupo de uma categoria ou tipo de registro). */
  detail?: string;
  action: string;
  entityLabel: string;
  warning?: string;
  canRestore?: boolean;
}

/**
 * Sub-tabela de registros excluídos, separada da listagem principal (que só
 * exibe linhas ativas). Permite consultar e reativar itens via `RestoreButton`.
 */
export function DeletedRowsTable({
  rows,
  title = "Registros excluídos",
  emptyLabel = "Nenhum registro excluído.",
  className,
}: {
  rows: DeletedRow[];
  title?: string;
  emptyLabel?: string;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  const formatDate = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  return (
    <section
      className={`shrink-0 overflow-hidden rounded-lg border border-amber-200/70 bg-amber-50/40 ${className ?? ""}`}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
      >
        <Trash2 size={14} />
        <span>
          {title}: {rows.length}
        </span>
        <ChevronDown
          size={15}
          className={`ml-auto transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded &&
        (rows.length > 0 ? (
          <div className="max-h-56 overflow-auto border-t border-amber-200/70 bg-white">
            <table className="min-w-full text-left text-xs">
              <thead className="sticky top-0 bg-amber-50/90 text-[11px] text-amber-900/70 uppercase">
                <tr>
                  <th className="px-4 py-2 font-semibold">ID</th>
                  <th className="px-4 py-2 font-semibold">Nome</th>
                  <th className="px-4 py-2 font-semibold">Detalhe</th>
                  <th className="px-4 py-2 font-semibold">Excluído em</th>
                  <th className="px-4 py-2 text-right font-semibold">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {rows.map((row) => (
                  <tr key={`${row.action}-${row.id}`} className="hover:bg-amber-50/40">
                    <td className="px-4 py-2 tabular-nums text-slate-500">
                      {row.id}
                    </td>
                    <td className="px-4 py-2 font-medium text-slate-800">
                      {row.nome}
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {row.detail ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {formatDate(row.deletedAt)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {row.canRestore !== false && (
                        <RestoreButton
                          id={row.id}
                          action={row.action}
                          nome={row.nome}
                          entityLabel={row.entityLabel}
                          warning={row.warning}
                          iconOnly
                          className="rounded-md p-1.5 text-amber-600 transition-colors hover:bg-amber-100"
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border-t border-amber-200/70 px-4 py-3 text-xs text-slate-500">
            {emptyLabel}
          </p>
        ))}
    </section>
  );
}
