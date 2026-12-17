export interface ApiListResponse<T> {
  data: T[];
  count: number;
}

export type SessionErrorCode = "SESSION_EXPIRED" | "INVALID_TOKEN";

export interface ApiResponse {
  response: string;
  /**
   * Machine-readable error code. Present on authentication failures so the
   * client can distinguish an expired session from a generic 401.
   */
  code?: SessionErrorCode;
}
