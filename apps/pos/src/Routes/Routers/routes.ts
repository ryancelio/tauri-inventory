import { createHashRouter } from "react-router";
import { checkApiStatus } from "../../backend/backendHelper";
import UpdateProgress, {
  updateProgressLoader,
} from "./Init/UpdateDownloadModal";
import AppRoutes from "./AppRoutes/AppRoutes";

export type ActionResponse<T> = {
  ok: boolean;
  response: string;
  errors?: T;
  code?: string;
  conflito?: import("@tauri-inventory/types").UniqueConflictInfo;
};

export interface ActionErrorData<T> {
  message: { response: string; code?: string; conflito?: import("@tauri-inventory/types").UniqueConflictInfo };
  errors?: T;
}

/** Preserva o payload 409 da API através do limite do Tauri/React Router. */
export function actionErrorResponse(e: any) {
  return {
    ok: false as const,
    response: e?.message?.response ?? "Erro desconhecido",
    code: e?.message?.code,
    conflito: e?.message?.conflito,
    errors: e?.errors,
  };
}

/** Só abre o modal de reativação quando o conflito é com um registro excluído. */
export function deletedConflictFromAction(data: any) {
  if (data?.ok !== false || data?.code !== "UNIQUE_CONFLICT") return null;
  if (!data.conflito?.deletedAt) return null;
  return data.conflito as import("@tauri-inventory/types").UniqueConflictInfo;
}

// const app = [];

export const router = createHashRouter([
  {
    // Separate, minimal route used by the dedicated update-progress window.
    // Avoids MainLayout chrome (TitleBar, middlewares) in the tiny window.
    path: "/update-progress",
    loader: updateProgressLoader,
    Component: UpdateProgress,
  },
  {
    // A verificação inicial de conexão é disparada pelo front em MainLayout.
    lazy: () => import("../Routers/Init/MainLayout"),
    children: [
      {
        path: "/",
        lazy: () => import("../Welcome/LoginLayout"),
      },
      {
        path: "/logout",
        lazy: () => import("../../context/logoutAction"),
      },
      {
        path: "/health-check",
        action: async () => {
          try {
            const res = await checkApiStatus();
            return { error: false, message: res.response };
          } catch (e: any) {
            return { error: true, message: e.message.response };
          }
        },
      },
     ...AppRoutes
    ],
  },
]);
