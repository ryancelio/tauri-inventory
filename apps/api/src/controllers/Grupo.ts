import { Request, Response, NextFunction } from "express";
import { Grupo } from "../models/models";
import {
  AuditLogAction,
  AuditLogLevel,
  AuditLogTargetType,
  IGrupo,
  IUsuario,
} from "@tauri-inventory/types";
import { ApiResponse } from "@tauri-inventory/types";
import { ValidationError } from "sequelize";
import GrupoModel from "../models/Grupo";
import sequelize from "../config/db";
import AuditLog from "../models/AuditLogs";
import {
  findUniqueConflict,
  toUniqueConflictResponse,
  uniqueConflictResponseFromError,
} from "../helpers/uniqueConflicts";

export const criarGrupo = async (
  req: Request<{}, {}, IGrupo>,
  res: Response<ApiResponse | IGrupo>,
  next: NextFunction,
) => {
  const grupo = req.body;
  const t = await sequelize.transaction();
  try {
    if (typeof grupo.nome === "string") {
      const conflict = await findUniqueConflict(Grupo, "nome", grupo.nome, undefined, t);
      if (conflict) {
        await t.rollback();
        return res.status(409).json(toUniqueConflictResponse("nome", grupo.nome, conflict));
      }
    }

    await Grupo.create(grupo as any, { transaction: t });
    await t.commit();

    res
      .status(201)
      .json({ response: `Grupo ${grupo.nome} criado com sucesso` });
  } catch (e: unknown) {
    await t.rollback();
    console.error("Failed to create grupo: ", e);
    if (typeof grupo.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Grupo, "nome", grupo.nome);
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    let error = "Erro desconhecido ao criar grupo";
    let status = 500;

    if (e instanceof ValidationError) {
      status = 400;
      if (e.errors && e.errors.length > 0) {
        const msg = e.errors[0].message;
        if (msg === "PRIMARY must be unique") {
          error = "Erro ao criar grupo, ID já existente no banco de dados.";
        } else if (msg === "O nome do grupo já está em uso.") {
          error = "Erro ao criar grupo, nome já existente no banco de dados.";
        } else {
          error = msg;
        }
      }
    }
    res.status(status).json({ response: error });
  }
};

// export const listarGruposFiltrado = async (
//   req: Request<{}, {}, BaseQuery<IGrupo>>,
//   res: Response<ApiResponse | ApiListResponse<IGrupo>>,
//   next: NextFunction,
// ) => {
//   try {
//     const query = req.body;

//     // No request body, returns unfiltered limited results
//     if (!query) {
//       const { rows, count } = await Grupo.findAndCountAll({
//         limit: 50,
//       });
//       return res.json({ data: rows as unknown as IGrupo[], count: count });
//     }

//     const where = buildWhereClause(query);

//     const { limit, offset, order } = getAdditionalFilters(query);

//     const { rows, count } = await Grupo.findAndCountAll({
//       where,
//       limit,
//       offset,
//       order: order as Order,
//       raw: true,
//     });

//     res.status(200).json({ data: rows as unknown as IGrupo[], count: count });
//   } catch (e) {
//     console.error("Failed to list grupos: ", e);
//     res.status(500).json({ response: "Failed to list grupos" });
//   }
// };

export const listarGrupos = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const getDeleted = req.query.all?.toString().toLowerCase() === "true";
    const grupos = await Grupo.findAll({
      include: {
        association: "categorias",
        attributes: { exclude: ["grupoId"] },
        paranoid: !getDeleted,
      },
      paranoid: !getDeleted,
    });
    res.status(200).json(grupos);
  } catch (e) {
    console.error("Failed to list grupos", e);
    res.status(500).json({ response: "Failed to list grupos" });
  }
};

export const obterGrupo = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse | IGrupo>,
  next: NextFunction,
) => {
  try {
    const id = req.params.id;
    const grupo = await Grupo.findByPk(id, { raw: true });

    if (!grupo) {
      return res.status(404).json({ response: "Grupo not found" });
    }

    res.status(200).json(grupo as unknown as IGrupo);
  } catch (e) {
    console.error("Failed to get grupo: ", e);
    res.status(500).json({ response: "Failed to get grupo" });
  }
};

export const alterarGrupo = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const id = req.params.id;
  const grupo = req.body;
  const t = await sequelize.transaction();
  try {
    const existing = await Grupo.findByPk(String(id), { transaction: t });
    if (!existing) {
      await t.rollback();
      return res
        .status(404)
        .json({ response: "Grupo to be updated not found" });
    }

    if (typeof grupo.nome === "string") {
      const conflict = await findUniqueConflict(Grupo, "nome", grupo.nome, Number(id), t);
      if (conflict) {
        await t.rollback();
        return res.status(409).json(toUniqueConflictResponse("nome", grupo.nome, conflict));
      }
    }

    await existing.update(grupo, { transaction: t });
    await t.commit();
    return res.status(200).json({ response: `Grupo ${id} updated` });
  } catch (e) {
    await t.rollback();
    console.error("Failed to update grupo: ", e);
    if (typeof grupo.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Grupo, "nome", grupo.nome, Number(id));
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    if (e instanceof ValidationError) {
      return res.status(400).json({ response: e.errors[0]?.message ?? "Failed to update grupo" });
    }
    res.status(500).json({ response: "Failed to update grupo" });
  }
};

export const deletarGrupo = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = req.params.id || req.body.id;

    const grupo = await GrupoModel.findByPk(id);

    if (grupo) {
      await grupo.destroy();
    } else {
      return res
        .status(404)
        .json({ response: "Grupo a ser deletado não encontrado" });
    }

    return res.status(200).json({ response: `Grupo ${id} deletado` });
  } catch (e) {
    console.error("Failed to delete grupo: ", e);
    res.status(500).json({ response: "Falha interna ao deletar grupo" });
  }
};

export const restaurarGrupo = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse>,
) => {
  let nomeParaConflito: string | undefined;
  const t = await sequelize.transaction();
  try {
    const id = Number(req.params.id);
    const user = req.user as IUsuario;
    const grupo = await GrupoModel.findByPk(id, { paranoid: false, transaction: t });
    if (!grupo) {
      await t.rollback();
      return res.status(404).json({ response: "Grupo não encontrado" });
    }
    if (!grupo.deletedAt) {
      await t.rollback();
      return res.status(400).json({ response: "Grupo já está ativo" });
    }
    nomeParaConflito = grupo.nome;
    const conflict = await findUniqueConflict(Grupo, "nome", grupo.nome, id, t);
    if (conflict && Number(conflict.id) !== id) {
      await t.rollback();
      return res.status(409).json(toUniqueConflictResponse("nome", grupo.nome, conflict));
    }
    await grupo.restore({ transaction: t });
    await AuditLog.create({
      acao: AuditLogAction.RESTORE,
      alvoTipo: AuditLogTargetType.GRUPO,
      alvoId: grupo.id,
      usuarioId: user.id,
      data: new Date(),
      ip: req.ip ?? null,
      dados: { restauracao: { nome: grupo.nome } },
      nivel: AuditLogLevel.NORMAL,
    } as any, { transaction: t });
    await t.commit();
    return res.status(200).json({ response: "Grupo restaurado com sucesso" });
  } catch (e) {
    await t.rollback();
    console.error("Failed to restore grupo: ", e);
    if (nomeParaConflito !== undefined) {
      const uniqueConflict = await uniqueConflictResponseFromError(
        e,
        Grupo,
        "nome",
        nomeParaConflito,
        Number(req.params.id),
      );
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    return res.status(500).json({ response: "Falha ao restaurar grupo" });
  }
};
