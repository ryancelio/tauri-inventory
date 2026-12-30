import { ILoja, UsuarioListing, UsuarioLogado } from "@tauri-inventory/types";
import { Store, UserRound, ShieldCheck, Users, ChevronUp } from "lucide-react";
import CreateButton from "../../Mercadorias/MercadoriaEdit/FormComponents/CreateButton";
import { AnimatePresence, motion } from "framer-motion";
import AddUsuarioModal from "./UsuariosModal";
import { RestoreButton } from "../../SharedComponents/RestoreButton";
import { useEffect, useMemo, useState, type ReactNode } from "react";

export default function UsersCard({
  usuario,
  users,
  inativos,
  canRestore,
  isDisabled,
  loja,
}: {
  usuario: UsuarioLogado;
  users: UsuarioListing[];
  inativos: UsuarioListing[];
  canRestore: (user: UsuarioListing) => boolean;
  isDisabled?: boolean;
  loja: ILoja;
}) {
  const [addModal, setAddModal] = useState<ILoja | null>(null);
  const [editModal, setEditModal] = useState<UsuarioListing | null>(null);

  // `deletedAt` é a única fonte de verdade: ativos na listagem principal,
  // inativos (soft-deleted) na seção expandável com restauração.
  const usuariosAtivos = useMemo(
    () => users.filter((user) => !user.deletedAt),
    [users],
  );
  const usuariosInativos = useMemo(
    () => inativos.filter((user) => Boolean(user.deletedAt)),
    [inativos],
  );

  const handleDoubleClickActive = (user: UsuarioListing) => {
    if (isDisabled) return;
    if (usuario.local.id === loja.id || usuario.funcao === "admin") {
      setEditModal(user);
    }
  };

  const [expandedInactive, setExpandedInactive] = useState(false);

  useEffect(() => {
    if (usuariosInativos.length === 0) {
      setExpandedInactive(false);
    }
  }, [usuariosInativos, setExpandedInactive]);

  return (
    <>
      <AnimatePresence>
        {addModal && (
          <AddUsuarioModal
            loja={addModal}
            isNew
            onClose={() => setAddModal(null)}
          />
        )}
        {editModal && (
          <AddUsuarioModal
            loja={editModal.local}
            onClose={() => setEditModal(null)}
            usuario={editModal}
          />
        )}
      </AnimatePresence>
      <div className="flex min-h-105 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Header */}
        <div className="border-b border-slate-200 bg-slate-50/60 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-xl bg-slate-100 p-2.5 text-slate-600">
                <Store size={20} />
              </div>

              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold text-slate-800">
                  {loja.nome}
                </h1>

                <p className="text-sm text-slate-500">
                  {usuariosAtivos.length + usuariosInativos.length} usuário
                  {usuariosAtivos.length + usuariosInativos.length !== 1 && "s"}
                </p>
              </div>
            </div>
            <CreateButton
              disabled={isDisabled}
              onClick={() => setAddModal(loja)}
              className="size-9"
            />
          </div>
        </div>

        {/* Tabela */}
        <div
          className={`h-full ${
            usuariosAtivos.length > 0 || expandedInactive
              ? "overflow-y-auto"
              : "overflow-hidden"
          }`}
        >
          {usuariosAtivos.length > 0 || usuariosInativos.length > 0 ? (
            <div className="flex h-full flex-col justify-between divide-y divide-slate-100">
              <div className="grow">
                {usuariosAtivos.length > 0 ? (
                  usuariosAtivos.map((user) => (
                    <UserRow
                      key={user.id}
                      loja={loja}
                      user={user}
                      handleDoubleClick={handleDoubleClickActive}
                    />
                  ))
                ) : (
                  <EmptyUserList
                    onClick={() => setAddModal(loja)}
                    isDisabled={isDisabled}
                    active
                  />
                )}
              </div>
              <div className="flex w-full flex-col">
                <button
                  className={`flex items-center border-b border-slate-200 bg-gray-50 px-4 py-2.5 text-center ${
                    usuariosInativos.length > 0 && "hover:bg-slate-100"
                  } group`}
                  type="button"
                  onClick={() => {
                    if (usuariosInativos.length === 0) return;
                    return setExpandedInactive(!expandedInactive);
                  }}
                >
                  <span
                    className={`text-sm font-semibold text-slate-500 transition-colors ${
                      usuariosInativos.length > 0 && "group-hover:text-slate-800"
                    } ${expandedInactive && "text-slate-800"}`}
                  >
                    Usuarios Inativos: {usuariosInativos.length}
                  </span>
                  {usuariosInativos.length > 0 && (
                    <ChevronUp
                      className={`${
                        expandedInactive ? "rotate-180" : "rotate-0"
                      } ml-auto size-6 rounded-full p-1 transition-all ease-out hover:bg-slate-300`}
                    />
                  )}
                </button>
                <AnimatePresence>
                  {expandedInactive && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="flex max-h-1/2 flex-col overflow-hidden"
                    >
                      {usuariosInativos.map((inativo) => (
                        <UserRow
                          key={inativo.id}
                          loja={loja}
                          user={inativo}
                          action={
                            canRestore(inativo) ? (
                              <RestoreButton
                                id={inativo.id}
                                action="/gerente/usuarios"
                                nome={inativo.nome}
                                entityLabel="usuário"
                              />
                            ) : undefined
                          }
                        />
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            <EmptyUserList onClick={() => setAddModal(loja)} isDisabled={isDisabled} />
          )}
        </div>
      </div>
    </>
  );
}

function EmptyUserList({
  onClick,
  active,
  isDisabled,
}: {
  isDisabled?: boolean;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
          <Users size={30} className="text-slate-400" />
        </div>

        <h2 className="text-lg font-semibold text-slate-700">
          {`Nenhum usuário ${active ? "ativo" : ""} encontrado`}
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          Adicione usuários para esta loja.
        </p>

        <CreateButton
          disabled={isDisabled || false}
          onClick={onClick}
          className="mt-5 inline-flex h-11"
          label="Adicionar Usuário"
        />
      </div>
    </div>
  );
}

function UserRow({
  handleDoubleClick,
  user,
  loja,
  action,
}: {
  handleDoubleClick?: (user: UsuarioListing) => void;
  user: UsuarioListing;
  loja: ILoja;
  action?: ReactNode;
}) {
  return (
    <div
      className="group p-4 transition-all hover:bg-slate-50"
      key={user.id}
      onDoubleClick={() => {
        handleDoubleClick?.(user);
      }}
    >
      <div className="flex items-center gap-3">
        {/* Avatar */}
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
          <UserRound size={20} className="text-slate-600" />
        </div>

        {/* Dados */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className={`truncate font-medium ${
                user.deletedAt ? "text-slate-400 line-through" : "text-slate-800"
              }`}
            >
              {user.nome}
            </h2>

            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
              #{user.id}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <ShieldCheck size={14} className="text-slate-400" />

            <p className="text-sm text-slate-500 capitalize">{user.funcao}</p>
          </div>
        </div>

        {action}

        {/* Loja */}
        <div className="hidden h-9 items-center justify-center rounded-xl bg-slate-100 px-3 text-sm font-medium text-slate-700 sm:flex">
          {loja.nome}
        </div>
      </div>
    </div>
  );
}
