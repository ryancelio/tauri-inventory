import type { ReactNode } from "react";
import { RotateCcw, Save, TriangleAlert } from "lucide-react";
import type { UniqueConflictInfo } from "@tauri-inventory/types";
import FullscreenModalWrapper from "./FullscreenModal";

/**
 * Shown when a create hits the global unique key and the owner is a
 * soft-deleted row. The controller keeps the active row untouched, so the
 * caller can either bring the old id back or keep filling the form.
 */
export default function DeletedConflictModal({
  conflito,
  onRestore,
  onChooseAnother,
  isSaving = false,
  entityLabel = "registro",
  extraWarning,
  children,
}: {
  conflito: UniqueConflictInfo;
  onRestore: () => void;
  onChooseAnother: () => void;
  isSaving?: boolean;
  entityLabel?: string;
  extraWarning?: string;
  children?: ReactNode;
}) {
  return (
    <FullscreenModalWrapper
      handleClose={onChooseAnother}
      closeButton
      role="alertdialog"
      ariaLabel="Reativar registro excluído"
      cardWrapperClass="max-w-md"
    >
      <div className="flex h-full flex-col p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <TriangleAlert size={18} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">
              Reativar registro excluído
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Já existe um {entityLabel} excluído com este valor. Cada nome só
              pode pertencer a um registro, mesmo entre excluídos.
            </p>
          </div>
        </div>

        <div className="my-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-semibold">{conflito.valor}</p>
          <p className="mt-1 text-xs">
            Registro #{conflito.id} · excluído em{" "}
            {new Date(conflito.deletedAt as string).toLocaleString("pt-BR")}
          </p>
          {extraWarning && (
            <p className="mt-2 text-xs font-medium">{extraWarning}</p>
          )}
        </div>

        {children}

        <div className="mt-auto flex flex-col-reverse justify-end gap-3 border-t border-gray-100 pt-4 sm:flex-row">
          <button
            type="button"
            onClick={onChooseAnother}
            disabled={isSaving}
            className="flex items-center justify-center gap-2 rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-200 disabled:opacity-50"
          >
            <Save size={17} />
            Escolher outro nome
          </button>
          <button
            type="button"
            onClick={onRestore}
            disabled={isSaving}
            className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 font-medium text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
          >
            <RotateCcw size={17} />
            Reativar registro excluído
          </button>
        </div>
      </div>
    </FullscreenModalWrapper>
  );
}
