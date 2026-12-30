import { invoke } from "@tauri-apps/api/core";
import type {
  ApiResponse,
  RestorableEntityType,
  RestorePreview,
} from "@tauri-inventory/types";

/** Informa o registro e os proprietários excluídos que voltarão juntos. */
export async function getRestorePreview(
  tipo: RestorableEntityType,
  id: number,
) {
  return await invoke<RestorePreview>("get_restore_preview", { tipo, id });
}

export async function restoreMercadoria(id: number) {
  return await invoke<ApiResponse>("restore_mercadoria", { id });
}
