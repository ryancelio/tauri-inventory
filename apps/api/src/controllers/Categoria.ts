import { Request, Response, NextFunction } from "express";
import { Categoria } from "../models/models";
import {
  AuditLogAction,
  AuditLogLevel,
  AuditLogTargetType,
  ICategoria,
} from "@tauri-inventory/types";
import { ApiResponse, ApiListResponse } from "@tauri-inventory/types";
import { BaseQuery } from "@tauri-inventory/types";
import {
  buildWhereClause,
  getAdditionalFilters,
} from "../config/utils/whereBuilder";
import { Order, ValidationError } from "sequelize";
import CategoriaModel from "../models/Categoria";
import sequelize from "../config/db";
import MercadoriaModel from "../models/Mercadoria";
import AuditLog from "../models/AuditLogs";
import {
  findUniqueConflict,
  toUniqueConflictResponse,
  uniqueConflictResponseFromError,
} from "../helpers/uniqueConflicts";
import {
  RestoreDependencyConflictError,
  restoreDeletedAncestors,
} from "../helpers/restoreDependencies";

export const criarCategoria = async (
  req: Request<{}, {}, ICategoria>,
  res: Response<ApiResponse | ICategoria>,
  next: NextFunction,
) => {
  const categoria = req.body;
  const t = await sequelize.transaction();
  try {
    if (typeof categoria.nome === "string") {
      const conflict = await findUniqueConflict(Categoria, "nome", categoria.nome, undefined, t);
      if (conflict) {
        await t.rollback();
        return res.status(409).json(toUniqueConflictResponse("nome", categoria.nome, conflict));
      }
    }

    await Categoria.create(categoria as any, { transaction: t });
    await t.commit();

    res.status(201).json({ response: "Categoria criada com sucesso!" });
  } catch (e: unknown) {
    await t.rollback();
    console.error("Failed to create categoria:", e);

    if (typeof categoria.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Categoria, "nome", categoria.nome);
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }

    let error = "Erro desconhecido ao criar categoria";
    let status = 500;

    if (e instanceof ValidationError) {
      status = 400;
      const validationError = e.errors[0];

      if (validationError?.validatorKey === "isUnique") {
        if (validationError.path === "nome") {
          error =
            "Erro ao criar categoria, já existe uma categoria com o mesmo nome.";
        } else {
          error = validationError.message;
        }
      } else if (validationError?.message === "PRIMARY must be unique") {
        error =
          "Erro ao criar categoria, já existe uma categoria com o mesmo ID.";
      } else if (validationError?.message) {
        error = validationError.message;
      }
    }

    res.status(status).json({ response: error });
  }
};

// export const listarCategoriasFiltrado = async (
//   req: Request<{}, {}, BaseQuery<ICategoria>>,
//   res: Response<ApiResponse | ApiListResponse<ICategoria>>,
//   next: NextFunction,
// ) => {
//   try {
//     const query = req.body;

//     if (!query || Object.keys(query).length === 0) {
//       const { rows, count } = await Categoria.findAndCountAll({
//         limit: 50,
//         raw: true,
//       });
//       return res.json({ data: rows as unknown as ICategoria[], count: count });
//     }

//     const where = buildWhereClause(query);

//     const { limit, offset, order } = getAdditionalFilters(query);

//     const { rows, count } = await Categoria.findAndCountAll({
//       where,
//       limit,
//       offset,
//       order: order as Order,
//       raw: true,
//     });

//     res
//       .status(200)
//       .json({ data: rows as unknown as ICategoria[], count: count });
//   } catch (e) {
//     console.error("Failed to list categorias: ", e);
//     res.status(500).json({ response: "Failed to list categorias" });
//   }
// };

export const listarCategorias = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const getDeleted = req.query.all?.toString().toLowerCase() === "true";
    const categorias = await Categoria.findAll({
      include: {
        association: "grupo",
        paranoid: !getDeleted,
      },
      raw: true,
      nest: true,
      attributes: { exclude: ["grupoId"] },
      paranoid: !getDeleted,
    });
    res.status(200).json(categorias);
  } catch (e) {
    res.status(500).json({ response: "Failed to list categorias" });
  }
};

export const obterCategoria = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse | ICategoria>,
  next: NextFunction,
) => {
  try {
    const id = req.params.id;
    const categoria = await Categoria.findByPk(id, { raw: true });

    if (!categoria) {
      return res.status(404).json({ response: "Categoria not found" });
    }

    res.status(200).json(categoria as unknown as ICategoria);
  } catch (e) {
    console.error("Failed to get categoria: ", e);
    res.status(500).json({ response: "Failed to get categoria" });
  }
};

export const alterarCategoria = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const id = req.params.id || req.body.id;
  const categoria = req.body;
  const t = await sequelize.transaction();
  try {
    const existing = await Categoria.findByPk(id, { transaction: t });
    if (!existing) {
      await t.rollback();
      return res
        .status(404)
        .json({ response: "Categoria to be updated not found" });
    }

    if (typeof categoria.nome === "string") {
      const conflict = await findUniqueConflict(
        Categoria,
        "nome",
        categoria.nome,
        Number(id),
        t,
      );
      if (conflict) {
        await t.rollback();
        return res
          .status(409)
          .json(toUniqueConflictResponse("nome", categoria.nome, conflict));
      }
    }

    await existing.update(categoria, { transaction: t });
    await t.commit();
    return res.status(200).json({ response: `Categoria ${id} atualizada` });
  } catch (e) {
    await t.rollback();
    console.error("Falha ao atualizar categoria: ", e);
    if (typeof categoria.nome === "string") {
      const uniqueConflict = await uniqueConflictResponseFromError(e, Categoria, "nome", categoria.nome, Number(id));
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    if (e instanceof ValidationError) {
      return res.status(400).json({ response: e.errors[0]?.message ?? "Falha ao atualizar categoria" });
    }
    res.status(500).json({ response: "Falha ao atualizar categoria" });
  }
};

export const deletarCategoria = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = req.params.id || req.body.id;
    const categoria = await Categoria.findByPk(id);
    if (!categoria) {
      return res
        .status(404)
        .json({ response: "Categoria a ser deletada nao encontrada" });
    }

    await categoria.destroy();

    return res.status(200).json({ response: `Categoria ${id} deleted` });
  } catch (e) {
    console.error("Failed to delete categoria: ", e);
    res.status(500).json({ response: "Failed to delete categoria" });
  }
};

// DELETE categorias/:oldCatId/reassign/:newCatId
export const deleteReassignCategoria = async (
  req: Request<{ oldCatId: string; newCatId: string }>,
  res: Response<ApiResponse>,
  next: NextFunction,
) => {
  const t = await sequelize.transaction();
  try {
    const { oldCatId, newCatId } = req.params;

    const oldCategoria = await CategoriaModel.findByPk(oldCatId, {
      transaction: t,
    });
    if (!oldCategoria) {
      await t.rollback();
      return res
        .status(404)
        .json({ response: "Categoria para ser deletada nao encontrada." });
    }

    const newCategoria = await CategoriaModel.findByPk(newCatId, {
      transaction: t,
    });
    if (!newCategoria) {
      await t.rollback();
      return res
        .status(400)
        .json({ response: "Categoria para ser atribuida nao encontrada." });
    }

    await MercadoriaModel.update(
      { categoriaId: newCategoria.get("id") },
      { where: { categoriaId: oldCategoria.get("id") }, transaction: t },
    );

    await oldCategoria.destroy({ transaction: t });

    await t.commit();
    res.status(200).json({
      response: `Categoria ${oldCategoria.get("nome")} deletada, mercadorias passadas para ${newCategoria.get("nome")}`,
    });
  } catch (e) {
    await t.rollback();
    console.error(e);

    res.status(500).json({ response: "Erro interno." });
  }
};

// GET /categorias/:id/mercadorias/count
export const getCatMercCount = async (
  req: Request<{ id: string }>,
  res: Response<number | ApiResponse>,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;

    const count = await MercadoriaModel.count({ where: { categoriaId: id } });

    res.status(200).json(count);
  } catch (e) {
    console.error(e);
    res.status(500).json({ response: "Erro interno." });
  }
};

export const restaurarCategoria = async (
  req: Request<{ id: string }>,
  res: Response<ApiResponse>,
) => {
  let nomeParaConflito: string | undefined;
  const t = await sequelize.transaction();
  try {
    const id = Number(req.params.id);
    const user = req.user as any;
    const categoria = await CategoriaModel.findByPk(id, { paranoid: false, transaction: t });
    if (!categoria) {
      await t.rollback();
      return res.status(404).json({ response: "Categoria não encontrada" });
    }
    if (!categoria.deletedAt) {
      await t.rollback();
      return res.status(400).json({ response: "Categoria já está ativa" });
    }
    nomeParaConflito = categoria.nome;
    const conflict = await findUniqueConflict(Categoria, "nome", categoria.nome, id, t);
    if (conflict && Number(conflict.id) !== id) {
      await t.rollback();
      return res.status(409).json(toUniqueConflictResponse("nome", categoria.nome, conflict));
    }
    // Se o grupo dono ainda estiver excluído, ele precisa voltar junto:
    // do contrário a categoria ficaria ativa dentro de um grupo invisível.
    const restauradosEmCadeia = await restoreDeletedAncestors(
      AuditLogTargetType.CATEGORIA,
      categoria.id,
      { transaction: t, usuarioId: user.id, ip: req.ip ?? null },
    );
    await categoria.restore({ transaction: t });
    await AuditLog.create({
      acao: AuditLogAction.RESTORE,
      alvoTipo: AuditLogTargetType.CATEGORIA,
      alvoId: categoria.id,
      usuarioId: user.id,
      data: new Date(),
      ip: req.ip ?? null,
      dados: { restauracao: { nome: categoria.nome } },
      nivel: AuditLogLevel.NORMAL,
    } as any, { transaction: t });
    await t.commit();
    return res.status(200).json({
      response: "Categoria restaurada com sucesso",
      restauradosEmCadeia,
    });
  } catch (e) {
    await t.rollback();
    console.error("Failed to restore categoria: ", e);
    if (e instanceof RestoreDependencyConflictError) {
      return res.status(409).json(e.payload);
    }
    if (nomeParaConflito !== undefined) {
      const uniqueConflict = await uniqueConflictResponseFromError(
        e,
        Categoria,
        "nome",
        nomeParaConflito,
        Number(req.params.id),
      );
      if (uniqueConflict) return res.status(409).json(uniqueConflict);
    }
    return res.status(500).json({ response: "Falha ao restaurar categoria" });
  }
};
