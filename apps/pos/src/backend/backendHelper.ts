import { invoke } from "@tauri-apps/api/core";
import { ApiResponse } from "@tauri-inventory/types";
import { UpdateMetadata } from "../Routes/Routers/Init/UpdateTypes";
import { load } from "@tauri-apps/plugin-store";

export type { UpdateMetadata };

export async function getLastBackupDate(raw?: boolean) {
  const date = (await invoke<string>("get_backup_date")).replace(/\"/g, "");
  if (raw) {
    return date;
  }
  return new Date(date).toLocaleDateString("pt-BR");
}

export async function checkApiStatus() {
  return await invoke<ApiResponse>("recheck_api_status");
}

export async function setOfflineMode(val: boolean) {
  await invoke("set_offline_mode", { val });
}

export async function getIsOfflineModeActive() {
  return await invoke<boolean>("get_offline_mode");
}

export async function getIsApiOnline() {
  return await invoke<boolean>("get_api_status");
}

export async function getApiStatusCheck() {
  return await invoke<{ isOnline: boolean; isChecking: boolean }>(
    "get_api_status_check",
  );
}
export type PrintingStatus =
  "Pending" | "Printing" | "Cancelled" | "Completed" | "Unknown";

export interface PrinterList {
  availablePrinters: string[];
  defaultPrinter?: string;
}

export async function getPrinters() {
  return await invoke<PrinterList>("get_printers_command");
}

// export async function getPrintJobStatus(printer: String) {
//   return await invoke<String>("check_print_job_status", { printer });
// }

export async function printPdf(printerName: string, pdfBytes: number[]) {
  return await invoke<ApiResponse>("print_pdf", { printerName, pdfBytes });
}
export async function getLastestBackup() {
  console.log("Baixando novo backup");

  return await invoke<ApiResponse>("get_latest_backup");
}

export async function checkLocalDbExists() {
  return await invoke<boolean>("check_db_exists");
}

export async function setLocalDbPassword(novaSenha: string) {
  return await invoke<ApiResponse>("set_db_pass", { pass: novaSenha });
}

// export async function setLocalDbPath(newPath: string) {
//   return await invoke<ApiResponse>("set_db_path", { newPath: newPath });
// }

export async function setApiUrl(newUrl: string) {
  return await invoke<ApiResponse>("change_api_url", {
    newUrl: newUrl,
  });
}

export async function automaticCheckUpdate(): Promise<UpdateMetadata | null> {
  return await invoke("automatic_update_check");
}
export async function automaticBackupDownload() {
  return await invoke<null>("automatic_backup_download");
}

export async function forceUpdateCheck(): Promise<UpdateMetadata | null> {
  return await invoke("force_check_update");
}

export async function getPendingUpdate(): Promise<UpdateMetadata | null> {
  return await invoke("command_get_pending_update");
}

export async function startUpdate() {
  await invoke("start_update");
}
export async function getApiUrl() {
  return await invoke<string>("command_get_api_url");
}

export interface ConfigCheckResult {
  apiUrl?: string;
}
export async function checkConfigIsComplete() {
  const store = await load("config.json");

  const apiUrl = await store.get<string>("api_url");
  const dbFilename = await store.get<string>("db_filename");

  let errors: ConfigCheckResult = {};

  if (dbFilename === undefined) {
    await store.set("db_filename", "sqlcipher.db");
  }

  if (apiUrl === undefined || apiUrl === "") {
    errors.apiUrl = "URL da API não configurada.";
  }

  return errors;
}

export async function getLastUpdateCheckDate() {
  const store = await load("config.json");
  return store.get<string>("last_update_date");
}
