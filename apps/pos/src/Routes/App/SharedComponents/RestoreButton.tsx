import { useEffect, useState } from "react";
import { useFetcher, useRevalidator } from "react-router";
import { RotateCcw } from "lucide-react";
import type { UniqueConflictInfo } from "@tauri-inventory/types";
import { useToast } from "../../../context/Toast/ToastContext";
import FullscreenInfoModal from "./InfoModal";
import DeletedConflictModal from "./DeletedConflictModal";
import RestoreCompanionsInfo, {
  entityTypeFromAction,
} from "./RestoreCompanionsInfo";

/** Botão de restore para linhas excluídas. O chamador aplica o guard de papel. */
export function RestoreButton({
  id,
  action,
  nome,
  entityLabel,
  warning,
  onRestored,
  iconOnly = false,
  className,
}: {
  id: number;
  action: string;
  nome: string;
  entityLabel: string;
  warning?: string;
  onRestored?: () => void;
  iconOnly?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const fetcher = useFetcher();
  const revalidator = useRevalidator();
  const toaster = useToast();

  useEffect(() => {
    if (!fetcher.data) return;
    toaster.toast({
      title: `Restaurar ${entityLabel}`,
      message: fetcher.data.response,
      type: fetcher.data.ok ? "success" : "error",
    });
    if (fetcher.data.ok) {
      setOpen(false);
      onRestored?.();
      revalidator.revalidate();
    }
  }, [fetcher.data]);

  const submit = () => {
    const formData = new FormData();
    formData.set("id", String(id));
    fetcher.submit(formData, { action, method: "PATCH" });
  };

  return (
    <>
      <button
        type="button"
        title={`Restaurar ${nome}`}
        aria-label={`Restaurar ${nome}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={
          className ??
          `flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none ${
            iconOnly ? "" : "border border-amber-200"
          }`
        }
      >
        <RotateCcw size={iconOnly ? 17 : 14} />
        {!iconOnly && "Restaurar"}
      </button>
      {open && (
        <FullscreenInfoModal
          title={`Restaurar ${entityLabel}`}
          information={`${nome} voltará a ficar ativo com o mesmo ID.`}
          caution
          fetcher={fetcher}
          onClose={() => setOpen(false)}
          actionLabel="Restaurar"
          action={submit}
        >
          {(() => {
            const tipo = entityTypeFromAction(action);
            return (
              <>
                {!tipo && warning && (
                  <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    {warning}
                  </p>
                )}
                {tipo && (
                  <RestoreCompanionsInfo
                    tipo={tipo}
                    id={id}
                    warning={warning}
                  />
                )}
              </>
            );
          })()}
        </FullscreenInfoModal>
      )}
    </>
  );
}

/**
 * Modal exibido quando um cadastro bate num nome pertencente a um registro
 * excluído. Usa o mesmo endpoint de restore, mas o fetcher é isolado do
 * formulário para que os dados digitados não sejam perdidos.
 */
export function DeletedConflictRestoreModal({
  conflito,
  action,
  entityLabel,
  extraWarning,
  onClose,
  onRestored,
}: {
  conflito: UniqueConflictInfo;
  action: string;
  entityLabel: string;
  extraWarning?: string;
  onClose: () => void;
  onRestored?: () => void;
}) {
  const fetcher = useFetcher();
  const revalidator = useRevalidator();
  const toaster = useToast();

  useEffect(() => {
    if (!fetcher.data) return;
    toaster.toast({
      title: `Restaurar ${entityLabel}`,
      message: fetcher.data.response,
      type: fetcher.data.ok ? "success" : "error",
    });
    if (fetcher.data.ok) {
      onRestored?.();
      revalidator.revalidate();
    }
  }, [fetcher.data]);

  const handleRestore = () => {
    const formData = new FormData();
    formData.set("id", String(conflito.id));
    fetcher.submit(formData, { action, method: "PATCH" });
  };

  const tipo = entityTypeFromAction(action);

  return (
    <DeletedConflictModal
      conflito={conflito}
      entityLabel={entityLabel}
      extraWarning={extraWarning}
      isSaving={fetcher.state !== "idle"}
      onRestore={handleRestore}
      onChooseAnother={onClose}
    >
      {tipo && <RestoreCompanionsInfo tipo={tipo} id={conflito.id} />}
    </DeletedConflictModal>
  );
}
