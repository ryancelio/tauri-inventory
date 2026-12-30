import { Request, Response, NextFunction } from "express";
import { Atributo } from "../models/models";
import {
  AuditLogAction,
  AuditLogLevel,
  AuditLogTargetType,
  IAtributo,
  IUsuario,
} from "@tauri-inventory/types";
import { ApiResponse, ApiListResponse } from "@tauri-inventory/types";
import { BaseQuery } from "@tauri-inventory/types";
import {
  buildWhereClause,
  getAdditionalFilters,
} from "../config/utils/whereBuilder";
import { CreationAttributes, Order, ValidationError } from "sequelize";
import AuditLog, { AuditCreate, getAuditChanges } from "../models/AuditLogs";
import sequelize from "../config/db";
import {
  findUniqueConflict,
  toUniqueConflictResponse,
  uniqueConflictResponseFromError,
} from "../helpers/uniqueConflicts";

export const criarAtributo = async (
  req: Request<{}, {}, CreationAttributes<Atributo>>,
  res: Response<ApiResponse>,
  next: NextFunction,
) => {
  const atributo = req.body;
  const t = await sequelize.transaction();
  try {
    const user = req.user as IUsuario;
    if (typeof atributo.nome === "string") {
      atributo.nome = atributo.nome.toLowerCase();
    }

    if (typeof atributo.nome === "string") {
      const conflict = await findUniqueConflict(Atributo, "nome", atributo.nome, undefined, t);
      if (conflict) {
        await t.rollback();
        return res.status(409).json(toUniqueConflictResponse("nome", atributo.nome, conflict));
      }
    }

    const newAtributo = await Atributo.create(atributo, { transaction: t });
    const log: AuditCreate = {
      acao: AuditLogAction.CREATE,
      alvoTipo: AuditLogTargetType.ATRIBUTO,
      alvoId: newAtributo.id,
      usuarioId: user.id,
      data: new Date(),
      ip: req.ip ?? null,
      dados: { criacao: newAtributo },
      nivel: AuditLogLevel.NORMAL,
    };
    await AuditLog.create(log, { transaction: t });
    await t.commit();
    return res.status(201).json({ response: "Atributo criado com sucesso" });
  } catch (e: unknown) {
    await t.rollback();
    console.error("Failed to create atributo: ", e);
    if (typeof atributo.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Atributo, "nome", atributo.nome);
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    let error = "Erro desconhecido ao criar atributo";
    let status = 500;

    if (e instanceof ValidationError) {
      status = 400;
      if (e.errors && e.errors.length > 0) {
        const msg = e.errors[0].message;
        if (msg === "PRIMARY must be unique") {
          error = "Erro ao criar atributo, ID já existente no banco de dados.";
        } else if (msg === "O nome do atributo já está em uso.") {
          error = "Erro ao criar atributo, nome já existente no banco de dados.";
        } else {
          error = msg;
        }
      }
    }
    return res.status(status).json({ response: error });
  }
};

// export const listarAtributosFiltrado = async (
//   req: Request<{}, {}, BaseQuery<IAtributo>>,
//   res: Response<ApiResponse | ApiListResponse<IAtributo>>,
//   next: NextFunction,
// ) => {
//   try {
//     const query = req.body;

//     if (!query || Object.keys(query).length === 0) {
//       const { rows, count } = await Atributo.findAndCountAll({
//         limit: 50,
//         raw: true,
//       });
//       return res.json({ data: rows as unknown as IAtributo[], count: count });
//     }

//     const where = buildWhereClause(query);

//     const { limit, offset, order } = getAdditionalFilters(query);

//     const { rows, count } = await Atributo.findAndCountAll({
//       where,
//       limit,
//       offset,
//       order: order as Order,
//       raw: true,
//     });

//     res
//       .status(200)
//       .json({ data: rows as unknown as IAtributo[], count: count });
//   } catch (e) {
//     console.error("Failed to list atributos: ", e);
//     res.status(500).json({ response: "Failed to list atributos" });
//   }
// };

export const listarAtributos = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const getDeleted = req.query.all?.toString().toLowerCase() === "true";
    const atributos = await Atributo.findAll({ raw: true, paranoid: !getDeleted });
    res.status(200).json(atributos);
  } catch (e) {
    console.error("Failed to list atributos: ", e);
    res.status(500).json({ response: "Failed to list atributos" });
  }
};

export const obterAtributo = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse | IAtributo>,
  next: NextFunction,
) => {
  try {
    const id = req.params.id;
    const atributo = await Atributo.findByPk(id, { raw: true });

    if (!atributo) {
      return res.status(404).json({ response: "Atributo not found" });
    }

    res.status(200).json(atributo as unknown as IAtributo);
  } catch (e) {
    console.error("Failed to get atributo: ", e);
    res.status(500).json({ response: "Failed to get atributo" });
  }
};

export const alterarAtributo = async (
  req: Request<{ id?: string }, CreationAttributes<Atributo>>,
  res: Response,
  next: NextFunction,
) => {
  const id = req.params.id || req.body.id;
  const newAtributo = req.body;
  const t = await sequelize.transaction();
  try {
    const user = req.user as IUsuario;
    if (typeof newAtributo.nome === "string") {
      newAtributo.nome = newAtributo.nome.toLowerCase();
    }

    const oldAtributo = await Atributo.findByPk(id, { transaction: t });
    if (!oldAtributo) {
      await t.rollback();
      return res
        .status(404)
        .json({ response: "Atributo to be updated not found" });
    }

    if (typeof newAtributo.nome === "string") {
      const conflict = await findUniqueConflict(Atributo, "nome", newAtributo.nome, Number(id), t);
      if (conflict) {
        await t.rollback();
        return res.status(409).json(toUniqueConflictResponse("nome", newAtributo.nome, conflict));
      }
    }

    const changes = getAuditChanges(oldAtributo, newAtributo);
    await oldAtributo.update(newAtributo, {
      transaction: t,
    });

    const log: AuditCreate = {
      acao: AuditLogAction.UPDATE,
      alvoTipo: AuditLogTargetType.ATRIBUTO,
      alvoId: oldAtributo.id,
      usuarioId: user.id,
      data: new Date(),
      ip: req.ip ?? null,
      dados: { alteracoes: changes },
      nivel: AuditLogLevel.NORMAL,
    };
    await AuditLog.create(log, { transaction: t });

    await t.commit();
    return res.status(200).json({ response: `Atributo ${id} updated` });
  } catch (e) {
    await t.rollback();
    console.error("Failed to update atributo: ", e);
    if (typeof newAtributo.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Atributo, "nome", newAtributo.nome, Number(id));
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    if (e instanceof ValidationError) {
      return res.status(400).json({ response: e.errors[0]?.message ?? "Failed to update atributo" });
    }
    res.status(500).json({ response: "Failed to update atributo" });
  }
};

export const deletarAtributo = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  const t = await sequelize.transaction();
  try {
    const id = req.params.id;
    const user = req.user as IUsuario;

    const atributo = await Atributo.findByPk(id);

    if (!atributo) {
      await t.rollback();
      return res
        .status(404)
        .json({ response: "Atributo to be deleted not found" });
    }
    await atributo.destroy({ transaction: t });

    const log: AuditCreate = {
      acao: AuditLogAction.DELETE,
      alvoTipo: AuditLogTargetType.ATRIBUTO,
      alvoId: atributo.id,
      usuarioId: user.id,
      data: new Date(),
      ip: req.ip ?? null,
      dados: null,
      nivel: AuditLogLevel.NORMAL,
    };
    await AuditLog.create(log, { transaction: t });

    await t.commit();
    return res.status(200).json({ response: `Atributo ${id} deleted` });
  } catch (e) {
    await t.rollback();
    console.error("Failed to delete atributo: ", e);
    res.status(500).json({ response: "Failed to delete atributo" });
  }
};

export const restaurarAtributo = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse>,
) => {
  let nomeParaConflito: string | undefined;
  const t = await sequelize.transaction();
  try {
    const id = Number(req.params.id);
    const user = req.user as IUsuario;
    const atributo = await Atributo.findByPk(id, { paranoid: false, transaction: t });
    if (!atributo) {
      await t.rollback();
      return res.status(404).json({ response: "Atributo não encontrado" });
    }
    if (!atributo.deletedAt) {
      await t.rollback();
      return res.status(400).json({ response: "Atributo já está ativo" });
    }
    nomeParaConflito = atributo.nome;
    const conflict = await findUniqueConflict(Atributo, "nome", atributo.nome, id, t);
    if (conflict && Number(conflict.id) !== id) {
      await t.rollback();
      return res.status(409).json(toUniqueConflictResponse("nome", atributo.nome, conflict));
    }
    await atributo.restore({ transaction: t });
    await AuditLog.create(
      {
        acao: AuditLogAction.RESTORE,
        alvoTipo: AuditLogTargetType.ATRIBUTO,
        alvoId: atributo.id,
        usuarioId: user.id,
        data: new Date(),
        ip: req.ip ?? null,
        dados: { restauracao: { nome: atributo.nome } },
        nivel: AuditLogLevel.NORMAL,
      },
      { transaction: t },
    );
    await t.commit();
    return res.status(200).json({ response: "Atributo restaurado com sucesso" });
  } catch (e) {
    await t.rollback();
    console.error("Failed to restore atributo: ", e);
    if (nomeParaConflito !== undefined) {
      const uniqueConflict = await uniqueConflictResponseFromError(
        e,
        Atributo,
        "nome",
        nomeParaConflito,
        Number(req.params.id),
      );
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    return res.status(500).json({ response: "Falha ao restaurar atributo" });
  }
};
