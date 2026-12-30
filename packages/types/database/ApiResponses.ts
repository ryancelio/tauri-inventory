export interface ApiListResponse<T> {
  data: T[];
  count: number;
}

import { AuditLogTargetType } from "./Logs.js";

export type SessionErrorCode = "SESSION_EXPIRED" | "INVALID_TOKEN";
export type ApiErrorCode = SessionErrorCode | "UNIQUE_CONFLICT";

/** Entidades que podem ser restauradas (não inclui `LOJA`, sem restore). */
export type RestorableEntityType = Exclude<
  AuditLogTargetType,
  AuditLogTargetType.LOJA
>;

export interface UniqueConflictInfo {
  id: number;
  campo: string;
  valor: string;
  deletedAt: string | null;
}

/** Linha excluída que será restaurada junto com o alvo principal. */
export interface RestoreCompanion {
  alvoTipo: RestorableEntityType;
  alvoId: number;
  nome: string;
}

export interface RestorePreview {
  alvoTipo: RestorableEntityType;
  alvoId: number;
  nome: string;
  companheiros: RestoreCompanion[];
}

export interface ApiResponse {
  response: string;
  /**
   * Machine-readable error code. Present on authentication failures so the
   * client can distinguish an expired session from a generic 401.
   */
  code?: ApiErrorCode;
  /**
   * Present when code is UNIQUE_CONFLICT. Identifies the existing row
   * (active or soft-deleted) that owns the conflicting value.
   */
  conflito?: UniqueConflictInfo;
  /** Linhas excluídas restauradas junto com o alvo na mesma transação. */
  restauradosEmCadeia?: RestoreCompanion[];
}
