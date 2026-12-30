import { Model, ModelStatic, Transaction } from "sequelize";
import {
  AuditLogAction,
  AuditLogLevel,
  AuditLogTargetType,
  RestorableEntityType,
  RestoreCompanion,
  RestorePreview,
} from "@tauri-inventory/types";
import AtributoModel from "../models/Atributo";
import AuditLog from "../models/AuditLogs";
import CategoriaModel from "../models/Categoria";
import FabricanteModel from "../models/Fabricante";
import GrupoModel from "../models/Grupo";
import MercadoriaModel from "../models/Mercadoria";
import UsuarioModel from "../models/Usuario";
import {
  findUniqueConflict,
  toUniqueConflictResponse,
  UniqueConflictApiResponse,
} from "./uniqueConflicts";

interface ParentRef {
  tipo: RestorableEntityType;
  id: number;
  nome: string;
  deletedAt: Date | string | null | undefined;
}

function deletedAtOf(row: Model): Date | string | null | undefined {
  return row.get("deletedAt") as Date | string | null | undefined;
}

interface RestorableModel {
  model: ModelStatic<Model>;
  campo: "nome" | "usuario";
  targetType: AuditLogTargetType;
}

const PARENT_MODELS: Record<
  "CATEGORIA" | "FABRICANTE" | "GRUPO",
  RestorableModel
> = {
  CATEGORIA: {
    model: CategoriaModel,
    campo: "nome",
    targetType: AuditLogTargetType.CATEGORIA,
  },
  FABRICANTE: {
    model: FabricanteModel,
    campo: "nome",
    targetType: AuditLogTargetType.FABRICANTE,
  },
  GRUPO: {
    model: GrupoModel,
    campo: "nome",
    targetType: AuditLogTargetType.GRUPO,
  },
};

export class RestoreDependencyConflictError extends Error {
  constructor(public readonly payload: UniqueConflictApiResponse) {
    super(payload.response);
  }
}

async function immediateParents(
  tipo: RestorableEntityType,
  id: number,
  transaction?: Transaction,
): Promise<ParentRef[]> {
  const opts = { paranoid: false, transaction };

  if (tipo === AuditLogTargetType.CATEGORIA) {
    const categoria = await CategoriaModel.findByPk(id, opts);
    if (!categoria) return [];
    const grupo = await GrupoModel.findByPk(categoria.grupoId, opts);
    return grupo
      ? [
          {
            tipo: AuditLogTargetType.GRUPO,
            id: grupo.id,
            nome: grupo.nome,
            deletedAt: deletedAtOf(grupo),
          },
        ]
      : [];
  }

  if (tipo === AuditLogTargetType.MERCADORIA) {
    const mercadoria = await MercadoriaModel.findByPk(id, opts);
    if (!mercadoria) return [];

    const parents: ParentRef[] = [];
    const fabricante = await FabricanteModel.findByPk(
      mercadoria.fabricanteId,
      opts,
    );
    if (fabricante) {
      parents.push({
        tipo: AuditLogTargetType.FABRICANTE,
        id: fabricante.id,
        nome: fabricante.nome,
        deletedAt: deletedAtOf(fabricante),
      });
    }

    const categoria = await CategoriaModel.findByPk(
      mercadoria.categoriaId,
      opts,
    );
    if (categoria) {
      parents.push({
        tipo: AuditLogTargetType.CATEGORIA,
        id: categoria.id,
        nome: categoria.nome,
        deletedAt: deletedAtOf(categoria),
      });
    }
    return parents;
  }

  // Atributo não tem pai; Grupo/Fabricante são raízes; Usuário pertence a
  // Loja, que não tem restore e é resolvida com `paranoid: false` na listagem.
  return [];
}

/**
 * Percorre a cadeia de proprietários e devolve apenas os que estão
 * soft-deleted, em ordem de restauração (ancestrais primeiro).
 * Ex.: Mercadoria -> Categoria -> Grupo devolve [Grupo, Categoria] se ambos
 * estiverem excluídos.
 */
export async function findDeletedAncestors(
  tipo: RestorableEntityType,
  id: number,
  transaction?: Transaction,
): Promise<RestoreCompanion[]> {
  const visited = new Set<string>();
  const companheiros: RestoreCompanion[] = [];

  const visit = async (currentTipo: RestorableEntityType, currentId: number) => {
    const key = `${currentTipo}#${currentId}`;
    if (visited.has(key)) return;
    visited.add(key);

    for (const parent of await immediateParents(
      currentTipo,
      currentId,
      transaction,
    )) {
      await visit(parent.tipo, parent.id);
      if (
        parent.deletedAt &&
        !companheiros.some(
          (c) => c.alvoTipo === parent.tipo && c.alvoId === parent.id,
        )
      ) {
        companheiros.push({
          alvoTipo: parent.tipo,
          alvoId: parent.id,
          nome: parent.nome,
        });
      }
    }
  };

  await visit(tipo, id);
  return companheiros;
}

/** Dados para exibir no modal antes de confirmar o restore. */
export async function buildRestorePreview(
  tipo: RestorableEntityType,
  id: number,
  transaction?: Transaction,
): Promise<RestorePreview | null> {
  let nome = "";
  switch (tipo) {
    case AuditLogTargetType.CATEGORIA: {
      const row = await CategoriaModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.nome;
      break;
    }
    case AuditLogTargetType.FABRICANTE: {
      const row = await FabricanteModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.nome;
      break;
    }
    case AuditLogTargetType.GRUPO: {
      const row = await GrupoModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.nome;
      break;
    }
    case AuditLogTargetType.MERCADORIA: {
      const row = await MercadoriaModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.descricao;
      break;
    }
    case AuditLogTargetType.ATRIBUTO: {
      const row = await AtributoModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.nome;
      break;
    }
    case AuditLogTargetType.USUARIO: {
      const row = await UsuarioModel.findByPk(id, {
        paranoid: false,
        transaction,
      });
      if (!row) return null;
      nome = row.nome;
      break;
    }
    default:
      return null;
  }

  return {
    alvoTipo: tipo,
    alvoId: id,
    nome,
    companheiros: await findDeletedAncestors(tipo, id, transaction),
  };
}

/**
 * Restaura, na mesma transação do alvo, todos os proprietários excluídos
 * necessários para que o registro volte a ficar válido e visível.
 * Cada proprietário passa pela checagem de unicidade e gera log `RESTORE`.
 * Lança `RestoreDependencyConflictError` (409) se algum nome estiver tomado.
 */
export async function restoreDeletedAncestors(
  tipo: RestorableEntityType,
  id: number,
  {
    transaction,
    usuarioId,
    ip,
  }: {
    transaction: Transaction;
    usuarioId: number;
    ip: string | null;
  },
): Promise<RestoreCompanion[]> {
  const companheiros = await findDeletedAncestors(tipo, id, transaction);

  for (const companheiro of companheiros) {
    if (
      companheiro.alvoTipo !== AuditLogTargetType.CATEGORIA &&
      companheiro.alvoTipo !== AuditLogTargetType.FABRICANTE &&
      companheiro.alvoTipo !== AuditLogTargetType.GRUPO
    ) {
      continue;
    }

    const info = PARENT_MODELS[companheiro.alvoTipo];
    const conflict = await findUniqueConflict(
      info.model,
      info.campo,
      companheiro.nome,
      companheiro.alvoId,
      transaction,
    );
    if (conflict && Number(conflict.id) !== companheiro.alvoId) {
      throw new RestoreDependencyConflictError(
        toUniqueConflictResponse(info.campo, companheiro.nome, conflict),
      );
    }

    const instancia = await info.model.findByPk(companheiro.alvoId, {
      paranoid: false,
      transaction,
    });
    if (!instancia || !deletedAtOf(instancia)) continue;

    await (instancia as any).restore({ transaction });
    await AuditLog.create(
      {
        acao: AuditLogAction.RESTORE,
        alvoTipo: info.targetType,
        alvoId: companheiro.alvoId,
        usuarioId,
        data: new Date(),
        ip,
        dados: {
          restauracao: {
            nome: companheiro.nome,
            emCadeia: true,
            para: `${tipo}#${id}`,
          },
        },
        nivel: AuditLogLevel.NORMAL,
      } as any,
      { transaction },
    );
  }

  return companheiros;
}
