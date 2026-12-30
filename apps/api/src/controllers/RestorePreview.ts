import { Request, Response } from "express";
import {
  AuditLogTargetType,
  isAuditLogTargetType,
  RestorableEntityType,
  RestorePreview,
} from "@tauri-inventory/types";
import { buildRestorePreview } from "../helpers/restoreDependencies";

/**
 * Prévia exibida no modal de restauração: informa o registro principal e
 * quais proprietários excluídos voltarão junto com ele na mesma transação.
 */
export async function getRestorePreview(
  req: Request<{ tipo: string; id: string }>,
  res: Response<RestorePreview | { response: string }>,
) {
  const { tipo, id: rawId } = req.params;
  const id = Number(rawId);
  if (
    !isAuditLogTargetType(tipo) ||
    tipo === AuditLogTargetType.LOJA ||
    !Number.isInteger(id)
  ) {
    return res
      .status(400)
      .json({ response: "Parâmetros de prévia de restauração inválidos" });
  }

  try {
    const preview = await buildRestorePreview(
      tipo as RestorableEntityType,
      id,
    );
    if (!preview) {
      return res.status(404).json({ response: "Registro não encontrado" });
    }
    return res.status(200).json(preview);
  } catch (e) {
    console.error("Failed to build restore preview: ", e);
    return res.status(500).json({ response: "Falha ao carregar prévia de restauração" });
  }
}
