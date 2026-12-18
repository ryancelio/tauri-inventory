import multer from "multer";
import { NextFunction, Request, Response, Router } from "express";
import {
  deleteKeyPhoto,
  deleteMercPhoto,
  getKeyPhotoList,
  getMercPhotoList,
  persistKeyPhoto,
  persistMercPhoto,
} from "../controllers/MercPhotos";
import { requiredRole, requiresAuth } from "../middlewares/auth";

const router = Router();

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS_PER_UPLOAD = 10;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const multerInstance = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_BYTES,
    files: MAX_PHOTOS_PER_UPLOAD,
  },
  fileFilter: (_req, file, cb) => {
    // Aceita somente imagens; os demais arquivos são descartados antes de
    // chegarem ao sharp.
    cb(null, ALLOWED_MIME_TYPES.has(file.mimetype));
  },
});

router.post(
  "/:id",
  requiresAuth,
  multerInstance.array("images"),
  persistMercPhoto,
);

router.post(
  "/key/:key",
  requiresAuth,
  multerInstance.array("images"),
  persistKeyPhoto,
);

router.get("/:mercId", getMercPhotoList);
router.get("/key/:key", getKeyPhotoList);
router.delete(
  "/:id",
  requiresAuth,
  requiredRole(["gerente", "admin"]),
  deleteMercPhoto,
);
router.delete(
  "/key/:id",
  requiresAuth,
  requiredRole(["gerente", "admin"]),
  deleteKeyPhoto,
);

// Multer (limites de tamanho/quantidade) lança antes do controller; sem isto
// o Express devolveria uma página HTML de erro em vez de um JSON da API.
router.use(
  (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        response:
          error.code === "LIMIT_FILE_SIZE"
            ? "Imagem muito grande."
            : "Upload de imagens inválido.",
      });
    }
    console.error(error);
    return res.status(500).json({ response: "Erro interno no servidor." });
  },
);

export default router;
