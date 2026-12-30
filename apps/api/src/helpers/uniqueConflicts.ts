import {
  Model,
  ModelStatic,
  Op,
  Transaction,
  UniqueConstraintError,
  WhereOptions,
} from "sequelize";
import { ApiResponse, UniqueConflictInfo } from "@tauri-inventory/types";

export type UniqueConflictApiResponse = ApiResponse & {
  code: "UNIQUE_CONFLICT";
  conflito: UniqueConflictInfo;
};

export type UniqueConflictField = string;

export interface ConflictRow {
  id: number;
  deletedAt?: Date | string | null;
  [key: string]: unknown;
}

/**
 * Finds a row (including soft-deleted ones) that owns `value` for `field`.
 * Returns null when no conflict exists.
 */
export async function findUniqueConflict<T extends Model>(
  model: ModelStatic<T>,
  field: UniqueConflictField,
  value: string,
  excludeId?: number,
  transaction?: Transaction,
): Promise<ConflictRow | null> {
  const where: WhereOptions = { [field]: value };
  if (excludeId !== undefined) {
    (where as Record<string, unknown>).id = { [Op.ne]: excludeId };
  }

  const row = await model.findOne({
    where,
    paranoid: false,
    attributes: ["id", field, "deletedAt"],
    transaction,
  });

  if (!row) return null;
  return row.get({ plain: true }) as ConflictRow;
}

export function toUniqueConflictResponse(
  field: string,
  value: string,
  row: ConflictRow,
): UniqueConflictApiResponse {
  const deletedAtRaw = row.deletedAt;
  const deletedAt =
    deletedAtRaw === null || deletedAtRaw === undefined
      ? null
      : typeof deletedAtRaw === "string"
        ? deletedAtRaw
        : new Date(deletedAtRaw).toISOString();

  return {
    response:
      deletedAt === null
        ? `Já existe um registro ativo com este ${field === "usuario" ? "usuário" : "nome"}.`
        : `Já existe um registro excluído com este ${field === "usuario" ? "usuário" : "nome"}.`,
    code: "UNIQUE_CONFLICT",
    conflito: {
      id: Number(row.id),
      campo: field,
      valor: value,
      deletedAt,
    },
  };
}

/**
 * Maps a database unique-index violation to the same 409 payload used by the
 * pre-check. Needed because the pre-check cannot see a row concurrently
 * inserted/updated by another transaction (MySQL unique indexes are global).
 * Returns null for unrelated errors or when the conflicting row disappeared.
 */
export async function uniqueConflictResponseFromError<T extends Model>(
  error: unknown,
  model: ModelStatic<T>,
  field: UniqueConflictField,
  value: string,
  excludeId?: number,
): Promise<UniqueConflictApiResponse | null> {
  if (!(error instanceof UniqueConstraintError)) return null;
  const conflict = await findUniqueConflict(model, field, value, excludeId);
  if (!conflict) return null;
  return toUniqueConflictResponse(field, value, conflict);
}
