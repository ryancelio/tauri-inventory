import { NextFunction, Request, Response } from "express";
import { ApiResponse, IMercadoriaPhotos } from "@tauri-inventory/types";
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";
import { CreationAttributes, Transaction } from "sequelize";
import sequelize from "../config/db";
import KeyPhotosModel from "../models/KeyPhotos";
import MercadoriaModel from "../models/Mercadoria";
import { MercadoriaKey } from "../models/MercadoriaKeys";
import { KeyPhoto, MercadoriaPhoto } from "../models/models";

// TODO
// PROD FILE PATH
export async function getUploadFolder() {
  const mainPath = path.join(__dirname, "../../upload/mercadorias/photos");

  await fs.mkdir(mainPath, { recursive: true });

  return mainPath;
}

/** Remove os arquivos gravados quando a operação falha. */
async function removeFiles(filePaths: string[]) {
  await Promise.all(
    filePaths.map((filePath) =>
      fs.rm(filePath, { force: true }).catch((e) => {
        console.error(`Falha ao remover arquivo ${filePath}:`, e);
      }),
    ),
  );
}

/** Evita que uma falha no rollback esconda o erro original da requisição. */
async function rollbackQuietly(t: Transaction) {
  try {
    await t.rollback();
  } catch (e) {
    console.error("Falha ao fazer rollback do upload:", e);
  }
}

/**
 * Grava as imagens e, para cada uma, executa o callback que cria o registro
 * no banco. `writtenFiles` recebe os caminhos à medida que são criados, para
 * que o chamador possa removê-los se qualquer etapa falhar depois disso.
 */
async function createPhotos(
  files: Express.Multer.File[],
  options: {
    filePath: string;
    identifier: string | number;
    callback: (filename: string) => Promise<void>;
    writtenFiles: string[];
  },
) {
  await fs.mkdir(path.join(options.filePath, "thumb"), {
    recursive: true,
  });

  for (const file of files) {
    const filename = `${options.identifier}-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const fullPath = path.join(options.filePath, `${filename}.webp`);
    const thumbPath = path.join(options.filePath, "thumb", `${filename}.webp`);

    // Fullsize optmized
    await sharp(file.buffer)
      .resize({
        width: 1920,
        height: 1080,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toFormat("webp", { quality: 80 })
      .toFile(fullPath);
    options.writtenFiles.push(fullPath);

    // Thumb
    await sharp(file.buffer)
      .resize({ width: 150, height: 150, fit: "cover" })
      .toFormat("webp", { quality: 75 })
      .toFile(thumbPath);
    options.writtenFiles.push(thumbPath);

    await options.callback(filename);
  }
}
// POST /photos/mercadorias/:id
export async function persistMercPhoto(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  const writtenFiles: string[] = [];
  const t = await sequelize.transaction();

  try {
    const mercadoriaId = Number(req.params.id);

    if (!Number.isInteger(mercadoriaId) || mercadoriaId <= 0) {
      await rollbackQuietly(t);
      return res.status(400).json({ response: "Id da mercadoria inválido" });
    }

    // Não grava arquivos no disco para uma mercadoria inexistente.
    const mercadoria = await MercadoriaModel.findByPk(mercadoriaId, {
      transaction: t,
    });

    if (!mercadoria) {
      await rollbackQuietly(t);
      return res.status(404).json({ response: "Mercadoria não encontrada." });
    }

    if (!req.files || req.files.length === 0) {
      await rollbackQuietly(t);
      return res.status(400).json({ response: "Nenhuma imagem enviada." });
    }

    const files = req.files as Express.Multer.File[];
    const mainPhotoPath = await getUploadFolder();
    const filePath = path.join(mainPhotoPath, String(mercadoriaId));

    await createPhotos(files, {
      filePath: filePath,
      identifier: mercadoriaId,
      writtenFiles,
      callback: async (filename: string) => {
        const payload: Partial<IMercadoriaPhotos> = {
          url: `${filename}.webp`,
          mercadoriaId: mercadoriaId,
        };
        await MercadoriaPhoto.create(payload, { transaction: t });
      },
    });

    await t.commit();
    res.status(200).json({ response: "Foto salva com sucesso" });
  } catch (e) {
    await rollbackQuietly(t);
    await removeFiles(writtenFiles);
    console.error(e);
    res.status(500).json({ response: "Erro interno do servidor" });
  }
}

// POST /photos/mercadorias/key/:key
export async function persistKeyPhoto(
  req: Request<{ key: string }, {}, {}>,
  res: Response,
  next: NextFunction,
) {
  const writtenFiles: string[] = [];
  const t = await sequelize.transaction();

  try {
    const mercadoriaKey = Number(req.params.key);

    if (!Number.isInteger(mercadoriaKey) || mercadoriaKey <= 0) {
      await rollbackQuietly(t);
      return res.status(400).json({ response: "Key da mercadoria inválido" });
    }

    // Não grava arquivos no disco para uma key inexistente.
    const keyRow = await MercadoriaKey.findByPk(mercadoriaKey, {
      transaction: t,
    });

    if (!keyRow) {
      await rollbackQuietly(t);
      return res
        .status(404)
        .json({ response: "Key de mercadoria não encontrada." });
    }

    if (!req.files || req.files.length === 0) {
      await rollbackQuietly(t);
      return res.status(400).json({ response: "Nenhuma imagem enviada." });
    }

    const files = req.files as Express.Multer.File[];
    const mainPhotoPath = await getUploadFolder();
    const filePath = path.join(mainPhotoPath, "key", String(mercadoriaKey));

    await createPhotos(files, {
      filePath: filePath,
      identifier: mercadoriaKey,
      writtenFiles,
      callback: async (filename: string) => {
        const payload: CreationAttributes<KeyPhotosModel> = {
          url: `${filename}.webp`,
          key: mercadoriaKey,
        };
        await KeyPhotosModel.create(payload, { transaction: t });
      },
    });

    await t.commit();
    res.status(200).json({ response: "Foto salva com sucesso" });
  } catch (e) {
    await rollbackQuietly(t);
    await removeFiles(writtenFiles);
    console.error(e);
    return res.status(500).json({ response: "Erro interno ao salvar fotos" });
  }
}

export async function getMercPhotoList(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { mercId } = req.params;

    if (!mercId) {
      return res.status(400).json({ response: "Id da mercadoria ausente." });
    }

    const photos = await MercadoriaPhoto.findAll({
      where: { mercadoriaId: mercId },
      attributes: ["id", "url"],
      raw: true,
    });

    res.status(200).json(photos);
  } catch (e) {
    console.error(`Erro ao listar fotos de mercadorias: ${e}`);
    res.status(500).json({ response: "Erro ao listar fotos." });
  }
}

export async function getKeyPhotoList(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { key } = req.params;
    if (!key) {
      return res.status(400).json({ response: "Key da mercadoria ausente." });
    }

    const photos = await KeyPhotosModel.findAll({
      where: { key: key },
      attributes: ["id", "url"],
      raw: true,
    });
    res.status(200).json(photos);
  } catch (e) {
    console.error(`Erro ao listar fotos de mercadorias: ${e}`);
    res.status(500).json({ response: "Erro ao listar fotos." });
  }
}

export async function deleteMercPhoto(
  req: Request,
  res: Response<ApiResponse | IMercadoriaPhotos>,
  next: NextFunction,
) {
  try {
    const id = req.params.id as string;

    const photoInfo = await MercadoriaPhoto.findByPk(id);

    if (!photoInfo) {
      return res.status(400).json({ response: "Foto nao encontrada." });
    }

    await photoInfo.destroy();

    const photo: IMercadoriaPhotos = {
      id: photoInfo.id,
      url: photoInfo.url,
      mercadoriaId: photoInfo.mercadoriaId,
      createdAt: photoInfo.createdAt,
      updatedAt: photoInfo.updatedAt,
      deletedAt: photoInfo.deletedAt,
    }

    res.status(200).json(photo);
  } catch (e) {
    console.error(e);
    res.status(500).json({ response: "Erro interno no servidor." });
  }
}

export async function deleteKeyPhoto(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;

    const keyPhotoInstance = await KeyPhoto.findByPk(id);

    if (!keyPhotoInstance) {
      return res.status(400).json({ response: "Foto nao encontrada." });
    }

    await keyPhotoInstance.destroy();

    res.status(200).json({ response: "Imagem apagada com sucesso." });
  } catch (e) {
    console.error(e);
    res.status(500).json({ response: "Erro interno no servidor." });
  }
}
