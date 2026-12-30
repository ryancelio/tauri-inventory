import { invoke } from "@tauri-apps/api/core";
import type {
 UniqueConflictInfo,
 UsuarioLogado,
} from "@tauri-inventory/types";

export interface RustApiError {
  code?: number;
  message: {
    response: string;
    code?: string;
    conflito?: UniqueConflictInfo;
  };
}

export interface SessionStatus {
  locked: boolean;
  expiresAt: number | null;
  sessionExpiresAt: number | null;
  idleTimeoutMs: number;
  offline: boolean;
}

export async function apiLogin(usuario: string, senha: string) {
  return await invoke<UsuarioLogado>("login", { usuario, senha });
}

export async function apiLogOut() {
  await invoke("logout");
}

export async function getSessionStatus() {
  return await invoke<SessionStatus>("get_session_status");
}

export async function touchSession(lastActivityMs?: number) {
  return await invoke<SessionStatus>("touch_session", { lastActivityMs });
}

export async function expireSession() {
  await invoke("expire_session");
}

export * from "./apiAtributos"
export * from "./apiCategorias"
export * from "./apiFabricante"
export * from "./apiGrupos"
export * from "./apiLogs"
export * from "./apiMercadoria"
export * from "./apiPhotos"
export * from "./apiUsuario"
export * from "./apiLojas"
export * from "./apiRestore"
