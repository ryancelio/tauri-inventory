import { useEffect, useState } from "react";
import { Info, TriangleAlert } from "lucide-react";
import {
  AuditLogTargetType,
  type RestorableEntityType,
  type RestorePreview,
} from "@tauri-inventory/types";
import { getRestorePreview } from "../../../api/apiRestore";

const TIPO_LABEL: Record<RestorableEntityType, string> = {
  [AuditLogTargetType.MERCADORIA]: "Mercadoria",
  [AuditLogTargetType.FABRICANTE]: "Fabricante",
  [AuditLogTargetType.CATEGORIA]: "Categoria",
  [AuditLogTargetType.GRUPO]: "Grupo",
  [AuditLogTargetType.USUARIO]: "Usuário",
  [AuditLogTargetType.ATRIBUTO]: "Atributo",
};

/**
 * Exibida nos modais de restauração: consulta a prévia do backend e mostra
 * explicitamente quais proprietários excluídos serão reativados junto com o
 * registro alvo, na mesma transação, preservando o mesmo ID.
 */
export default function RestoreCompanionsInfo({
  tipo,
  id,
  warning,
}: {
  tipo: RestorableEntityType;
  id: number;
  warning?: string;
}) {
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setPreview(null);
    setError(false);
    getRestorePreview(tipo, id)
      .then((result) => {
        if (active) setPreview(result);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [tipo, id]);

  return (
    <div className="mt-3 space-y-2">
      {warning && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <span>{warning}</span>
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Não foi possível verificar dependências excluídas neste momento.
        </p>
      )}

      {preview && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
          <p className="flex items-center gap-2 font-medium text-slate-800">
            <Info size={15} />
            Registros restaurados juntos
          </p>
          {preview.companheiros.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs">
              {preview.companheiros.map((companheiro) => (
                <li key={`${companheiro.alvoTipo}#${companheiro.alvoId}`}>
                  <strong>{TIPO_LABEL[companheiro.alvoTipo]}</strong>{" "}
                  {companheiro.nome}{" "}
                  <span className="text-slate-500">
                    (#{companheiro.alvoId})
                  </span>{" "}
                  — voltará a ficar ativo com o mesmo ID para que{" "}
                  {TIPO_LABEL[preview.alvoTipo]} também fique ativo.
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-slate-600">
              Nenhum outro registro excluído será restaurado junto com este.
            </p>
          )}
          {tipo === AuditLogTargetType.MERCADORIA && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" />
              Estoque excluído e fotos removidas com a mercadoria não voltam
              automaticamente.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function entityTypeFromAction(
  action: string,
): RestorableEntityType | null {
  if (action.endsWith("/atributos")) return AuditLogTargetType.ATRIBUTO;
  if (action.endsWith("/categorias")) return AuditLogTargetType.CATEGORIA;
  if (action.endsWith("/fabricantes")) return AuditLogTargetType.FABRICANTE;
  if (action.endsWith("/grupos")) return AuditLogTargetType.GRUPO;
  if (action.endsWith("/usuarios")) return AuditLogTargetType.USUARIO;
  if (action.endsWith("/mercadorias")) return AuditLogTargetType.MERCADORIA;
  return null;
}
