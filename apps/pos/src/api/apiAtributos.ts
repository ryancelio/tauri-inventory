import { invoke } from "@tauri-apps/api/core";
import { ApiResponse, atributoCreate, atributoUpdate, IAtributo } from "@tauri-inventory/types";

export async function getAtributos(getDeleted?: boolean) {
  return await invoke<IAtributo[]>("get_atributos", { getDeleted });
}

export async function createAtributo(atributo: atributoCreate) {
  return await invoke<ApiResponse>("create_atributo", { atributo });
}
export async function deleteAtributo(id: number) {
  return await invoke<ApiResponse>("delete_atributo", { id });
}
export async function alterarAtributo(atributo: atributoUpdate) {
  return await invoke<ApiResponse>("update_atributo", {
    id: atributo.id,
    atributo: atributo,
  });
}

export async function restoreAtributo(id: number) {
  return await invoke<ApiResponse>("restore_atributo", { id });
}
