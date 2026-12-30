import { invoke } from "@tauri-apps/api/core";
import { ApiResponse, GrupoDBSent, IGrupo } from "@tauri-inventory/types";

export async function getGrupos(getDeleted?: boolean) {
  return await invoke<IGrupo[]>("get_grupos", { getDeleted });
}

export async function createGrupo(nome: string) {
  const grupo = { id: null, nome: nome, updatedAt: null, createdAt: null };
  return await invoke<ApiResponse>("create_grupo", { grupo });
}

export async function deleteGrupo(id: number) {
  return await invoke<ApiResponse>("delete_grupo", { id });
}
export async function updateGrupo(id: number, grupo: GrupoDBSent) {
  return await invoke<ApiResponse>("update_grupo", { id, grupo });
}
export async function restoreGrupo(id: number) {
  return await invoke<ApiResponse>("restore_grupo", { id });
}
