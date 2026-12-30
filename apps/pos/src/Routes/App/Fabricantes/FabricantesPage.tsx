import { LoaderFunction, useFetcher, useLoaderData } from "react-router";
import { getFabricantes } from "../../../api/apiHelper";
import { useMemo, useState, useEffect } from "react";
import { Pencil, Search, Trash2, Plus, ChevronUp, X } from "lucide-react";
import FullscreenInfoModal from "../SharedComponents/InfoModal";
import FabricanteModal from "./FabricanteModal";
import { userContext } from "../../../context/contexts";
import { IFabricante, UsuarioLogado } from "@tauri-inventory/types";
import { useToast } from "../../../context/Toast/ToastContext";
import { getIsOfflineModeActive } from "../../../backend/backendHelper";
import { AnimatePresence, motion } from "motion/react";
import DeleteFabModal from "./DeleteFabModal";
import {
  DeletedRowsTable,
  DeletedRow,
} from "../SharedComponents/DeletedRowsTable";

export const loader: LoaderFunction = async ({ context }) => {
  const [fabricantes, todosFabricantes] = await Promise.all([
    getFabricantes(),
    getFabricantes(true),
  ]);
  const deletedFabricantes = todosFabricantes.filter((fab) =>
    Boolean(fab.deletedAt),
  );
  const isOfflineMode = await getIsOfflineModeActive();
  const usuario = context.get(userContext);
  return { fabricantes, deletedFabricantes, usuario, isOfflineMode };
};

export interface FabricantesPageLoaderData {
  fabricantes: IFabricante[];
  deletedFabricantes: IFabricante[];
  usuario: UsuarioLogado;
  isOfflineMode: boolean;
}

type SortColumn = "nome" | "id" | "createdAt";

const columns: { key: SortColumn; label: string; className: string }[] = [
  { key: "id", label: "ID", className: "w-28" },
  { key: "nome", label: "Nome", className: "" },
  { key: "createdAt", label: "Data de criação", className: "w-52" },
];

export function Component() {
  const { fabricantes, deletedFabricantes, usuario, isOfflineMode } =
    useLoaderData<FabricantesPageLoaderData>();
  const fetcher = useFetcher();
  const [filter, setFilter] = useState("");
  const [editingFab, setEditingFab] = useState<IFabricante | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortColumn>("id");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState<IFabricante | null>(
    null,
  );

  const actionData: { ok: boolean; response: string } = fetcher.data;
  const toaster = useToast();

  const canEdit = usuario.funcao !== "vendedor" && !isOfflineMode;

  useEffect(() => {
    if (actionData) {
      if (!actionData.ok) {
        setShowInfoModal(true);
      } else {
        toaster.toast({
          title: "Sucesso",
          message: actionData.response || "Fabricante salvo com sucesso!",
          type: "success",
        });
      }
    }
  }, [actionData]);

  // Filtro e ordenação
  const filteredFabricantes = useMemo(() => {
    let result = [...fabricantes];

    if (filter) {
      result = result.filter(
        (fab) =>
          fab.nome?.toLowerCase().includes(filter.toLowerCase()) ||
          fab.id?.toString().includes(filter),
      );
    }

    result.sort((a, b) => {
      const multiplier = sortOrder === "asc" ? 1 : -1;
      if (sortBy === "nome") {
        return multiplier * a.nome.localeCompare(b.nome);
      } else if (sortBy === "id") {
        return multiplier * (a.id - b.id);
      } else {
        return (
          multiplier *
          (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        );
      }
    });

    return result;
  }, [fabricantes, filter, sortBy, sortOrder]);

  const handleSort = (column: SortColumn) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const total = fabricantes.length;
  const filtered = filteredFabricantes.length;
  const hasFilter = filter.length > 0;

  const openEditor = (fab: IFabricante) => {
    if (!canEdit) return;
    setEditingFab(fab);
  };

  const deletedRows: DeletedRow[] = useMemo(
    () =>
      deletedFabricantes.map((fab) => ({
        id: fab.id,
        nome: fab.nome,
        deletedAt: fab.deletedAt,
        action: "/gerente/fabricantes",
        entityLabel: "fabricante",
        warning:
          "As mercadorias excluídas em cascata com este fabricante NÃO serão restauradas. Restaure cada mercadoria separadamente.",
        canRestore: canEdit,
      })),
    [deletedFabricantes, canEdit],
  );

  return (
    <>
      <AnimatePresence>
        {showInfoModal && actionData && (
          <FullscreenInfoModal
            title="Erro ao Salvar"
            information={actionData.response}
            caution={!actionData.ok}
            onClose={() => setShowInfoModal(false)}
          />
        )}
        {showConfirmModal && (
          <DeleteFabModal
            fabricante={showConfirmModal}
            fetcher={fetcher}
            onClose={() => setShowConfirmModal(null)}
          />
        )}
        {isCreating && (
          <FabricanteModal mode="create" onClose={() => setIsCreating(false)} />
        )}
        {editingFab && (
          <FabricanteModal
            fabricante={editingFab}
            mode="edit"
            onClose={() => setEditingFab(null)}
          />
        )}
      </AnimatePresence>

      <div
        className="flex h-full w-full flex-col overflow-hidden bg-[#f5f5f7] p-4 sm:p-6 lg:p-8"
        style={{
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif",
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-black/10 bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)]"
        >
          {/* Barra de ferramentas */}
          <header className="flex shrink-0 flex-col gap-3 border-b border-black/[0.07] bg-[#f6f6f6]/90 px-5 py-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-[17px] font-semibold tracking-tight text-neutral-900">
                Fabricantes
              </h1>
              <span className="text-[13px] text-neutral-500 tabular-nums">
                {hasFilter
                  ? `${filtered} de ${total}`
                  : `${total} ${total === 1 ? "item" : "itens"}`}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-neutral-400"
                />
                <input
                  type="text"
                  placeholder="Buscar por nome ou ID"
                  aria-label="Buscar fabricantes"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="h-8 w-64 rounded-lg border border-transparent bg-black/6 pr-8 pl-8 text-[13px] text-neutral-900 transition-[background-color,box-shadow,border-color] duration-150 placeholder:text-neutral-400 focus:border-[#007aff] focus:bg-white focus:ring-4 focus:ring-[#007aff]/25 focus:outline-none"
                />
                {filter && (
                  <button
                    onClick={() => setFilter("")}
                    aria-label="Limpar busca"
                    className="absolute top-1/2 right-2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-400/80 text-white transition-colors hover:bg-neutral-500"
                  >
                    <X size={10} strokeWidth={3} />
                  </button>
                )}
              </div>

              {usuario.funcao !== "vendedor" && (
                <button
                  onClick={() => setIsCreating(true)}
                  disabled={isOfflineMode}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-[#007aff] px-3 text-[13px] font-medium text-white shadow-sm transition-colors not-disabled:hover:bg-[#0a84ff] not-disabled:active:bg-[#0062cc] focus-visible:ring-4 focus-visible:ring-[#007aff]/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-neutral-400 disabled:shadow-none"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  Novo fabricante
                </button>
              )}
            </div>
          </header>

          {/* Tabela */}
          <div className="custom-scrollbar grow overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="sticky top-0 z-10 bg-white/85 backdrop-blur-xl">
                  {columns.map((col) => {
                    const active = sortBy === col.key;
                    return (
                      <th
                        key={col.key}
                        aria-sort={
                          active
                            ? sortOrder === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className={`border-b border-black/8 p-0 text-left font-medium ${col.className}`}
                      >
                        <button
                          onClick={() => handleSort(col.key)}
                          className={`flex w-full items-center gap-1 px-5 py-2 text-xs transition-colors focus-visible:bg-black/4 focus-visible:outline-none ${
                            active
                              ? "text-neutral-900"
                              : "text-neutral-500 hover:text-neutral-700"
                          }`}
                        >
                          {col.label}
                          <ChevronUp
                            size={12}
                            strokeWidth={2.5}
                            className={`transition-all duration-150 ${
                              active ? "opacity-100" : "opacity-0"
                            } ${active && sortOrder === "desc" ? "rotate-180" : ""}`}
                          />
                        </button>
                      </th>
                    );
                  })}
                  {canEdit && (
                    <th className="w-24 border-b border-black/8">
                      <span className="sr-only">Ações</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered > 0 ? (
                  filteredFabricantes.map((fab, index) => {
                    const selected = selectedId === fab.id;
                    return (
                      <tr
                        key={fab.id}
                        tabIndex={0}
                        aria-selected={selected}
                        onClick={() => setSelectedId(fab.id)}
                        onDoubleClick={() => openEditor(fab)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") openEditor(fab);
                        }}
                        className={`group transition-colors duration-100 focus-visible:outline-none ${
                          selected
                            ? "bg-blue-500 text-white"
                            : `hover:bg-[#007aff]/6 focus-visible:bg-[#007aff]/8 ${
                                index % 2 === 1 ? "bg-black/2.5" : ""
                              }`
                        }`}
                      >
                        <td className="px-5 py-2.5">
                          <span
                            className={`tabular-nums ${
                              selected ? "text-white/80" : "text-neutral-500"
                            }`}
                          >
                            {fab.id}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${
                                selected
                                  ? "bg-white/25 text-white"
                                  : "bg-neutral-200/80 text-neutral-600"
                              }`}
                            >
                              {fab.nome.charAt(0).toUpperCase()}
                            </div>
                            <span
                              className={`font-medium ${
                                selected ? "text-white" : "text-neutral-900"
                              }`}
                            >
                              {fab.nome}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <span
                            className={`tabular-nums ${
                              selected ? "text-white/80" : "text-neutral-500"
                            }`}
                          >
                            {new Date(fab.createdAt).toLocaleDateString(
                              "pt-BR",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              },
                            )}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="px-3 py-1.5">
                            <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity duration-100 group-focus-within:opacity-100 group-hover:opacity-100">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingFab(fab);
                                }}
                                className={`rounded-md p-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-[#007aff]/40 focus-visible:outline-none ${
                                  selected
                                    ? "text-white/80 hover:bg-white/20 hover:text-white"
                                    : "text-neutral-400 hover:bg-black/6 hover:text-neutral-700"
                                }`}
                                title="Editar fabricante"
                                aria-label={`Editar ${fab.nome}`}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowConfirmModal(fab);
                                }}
                                className={`rounded-md p-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-red-400/50 focus-visible:outline-none ${
                                  selected
                                    ? "text-white/80 hover:bg-white/20 hover:text-white"
                                    : "text-neutral-400 hover:bg-red-500/10 hover:text-[#ff3b30]"
                                }`}
                                title="Excluir fabricante"
                                aria-label={`Excluir ${fab.nome}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={canEdit ? 4 : 3} className="px-6 py-24">
                      <div className="flex flex-col items-center justify-center gap-1 text-center">
                        <Search
                          size={28}
                          strokeWidth={1.5}
                          className="mb-2 text-neutral-300"
                        />
                        <p className="text-[15px] font-semibold text-neutral-700">
                          {hasFilter
                            ? "Nenhum resultado"
                            : "Nenhum fabricante cadastrado"}
                        </p>
                        <p className="text-[13px] text-neutral-500">
                          {hasFilter
                            ? `Não há fabricantes correspondentes a “${filter}”.`
                            : "Clique em “Novo fabricante” para adicionar o primeiro."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Barra de status */}
          {filtered > 0 && (
            <footer className="flex shrink-0 items-center justify-between border-t border-black/[0.07] bg-[#f6f6f6]/90 px-5 py-1.5 text-[11px] text-neutral-500 backdrop-blur-xl">
              <span className="tabular-nums">
                {hasFilter
                  ? `${filtered} de ${total} itens`
                  : `${total} ${total === 1 ? "item" : "itens"}`}
              </span>
              {canEdit && <span>Clique duas vezes para editar</span>}
            </footer>
          )}
          <div className="shrink-0 px-4 pb-3">
            <DeletedRowsTable
              rows={deletedRows}
              title="Fabricantes excluídos"
            />
          </div>
        </motion.div>
      </div>
    </>
  );
}
