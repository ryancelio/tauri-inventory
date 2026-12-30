import {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  redirect,
  useLoaderData,
} from "react-router";
import { getLojas, getUsuarios } from "../../../../api/apiHelper";
import { Search, Users } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { getIsOfflineModeActive } from "../../../../backend/backendHelper";
import { userContext } from "../../../../context/contexts";
import UsersCard from "./UserCard";
import {
  createUsuarioAction,
  deactivateUsuarioAction,
  restoreUsuarioAction,
  updateUsuarioAction,
} from "../../../Routers/Actions/UsuariosActions";
import { UsuarioListing } from "@tauri-inventory/types";

export async function loader({ context }: LoaderFunctionArgs) {
  // `deletedAt` é a única fonte de verdade: a listagem principal traz os
  // usuários ativos e a seção "Usuarios Inativos" traz os soft-deleted.
  const todosUsuarios = await getUsuarios(true);
  const usuarios = todosUsuarios.filter((user) => !user.deletedAt);
  const usuariosInativos = todosUsuarios.filter((user) =>
    Boolean(user.deletedAt),
  );
  const usuarioLogado = context.get(userContext);
  const isOfflineMode = await getIsOfflineModeActive();
  const lojas = await getLojas();

  if (!usuarioLogado) {
    return redirect("/unauthorized");
  }

  return { usuarios, usuariosInativos, isOfflineMode, usuarioLogado, lojas };
}

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const method = request.method;
    const formData = await request.formData();

    let response = { response: "Resposta desconhecida." };

    switch (method) {
      case "POST":
        response = await createUsuarioAction(formData);
        break;
      case "PUT":
        response = await updateUsuarioAction(formData);
        const usuario = context.get(userContext);
        const id = Number(formData.get("id") as string);
        if (id === usuario?.id) {
          return redirect("/");
        }
        break;
      case "DELETE":
        response = await deactivateUsuarioAction(formData);
        break;
      case "PATCH":
        response = await restoreUsuarioAction(formData);
        break;
    }
    return { ok: true, response: response.response };
  } catch (e: any) {
    console.error(e);
    return {
      ok: false,
      response: e?.message?.response ?? "Erro desconhecido",
      code: e?.message?.code,
      conflito: e?.message?.conflito,
      errors: e?.errors,
    };
  }
}

export function Component() {
  const [search, setSearch] = useState("");

  const {
    usuarios,
    usuariosInativos,
    usuarioLogado,
    isOfflineMode,
    lojas,
  } = useLoaderData<typeof loader>();

  const matchesSearch = useCallback(
    (user: UsuarioListing) => {
      const term = search.toLowerCase();
      return (
        user.nome.toLowerCase().includes(term) ||
        user.funcao.toLowerCase().includes(term) ||
        user.id.toString().includes(search)
      );
    },
    [search],
  );

  const usuariosFiltrados = useMemo(
    () => usuarios.filter(matchesSearch),
    [usuarios, matchesSearch],
  );
  const inativosFiltrados = useMemo(
    () => usuariosInativos.filter(matchesSearch),
    [usuariosInativos, matchesSearch],
  );

  const canRestore = useCallback(
    (user: UsuarioListing) =>
      !isOfflineMode &&
      usuarioLogado.funcao !== "vendedor" &&
      user.id !== usuarioLogado.id &&
      (usuarioLogado.funcao === "admin" ||
        (usuarioLogado.local.id === user.local.id &&
          user.funcao !== "admin")),
    [isOfflineMode, usuarioLogado],
  );

  return (
    <>
      <div className="h-full w-full overflow-hidden bg-slate-50 p-3 md:p-5">
        <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Header */}
          <div className="border-b border-slate-200 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-slate-100 p-3 text-slate-600">
                  <Users size={24} />
                </div>

                <div>
                  <h1 className="text-2xl font-semibold text-slate-800">
                    Usuários
                  </h1>

                  <p className="text-sm text-slate-500">
                    Gerencie os usuários e permissões das lojas
                  </p>
                </div>
              </div>

              {/* Busca */}
              <div className="relative w-full lg:w-85">
                <Search
                  size={18}
                  className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  placeholder="Buscar usuário..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 transition-all outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
            </div>
          </div>

          {/* Cards */}
          <div className="grid min-h-0 grid-cols-1 gap-5 overflow-y-auto p-5 xl:grid-cols-3">
            {lojas.map((loja) => (
              <UsersCard
                key={loja.id}
                usuario={usuarioLogado}
                users={usuariosFiltrados.filter(
                  (user) => user.local.id === loja.id,
                )}
                inativos={inativosFiltrados.filter(
                  (user) => user.local.id === loja.id,
                )}
                canRestore={canRestore}
                isDisabled={
                  isOfflineMode ||
                  (usuarioLogado.funcao !== "admin" &&
                    usuarioLogado.local.id !== loja.id)
                }
                loja={loja}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
