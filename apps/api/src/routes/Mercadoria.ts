import { Router } from "express";
import {
  alterarMercadoria,
  criarMercadoria,
  deletarMercadoria,
  getAllSimilarMercs,
  listarMercadoriaKey,
  listarMercadorias,
  listarMercadoriasSimple,
  listarMercadoriasSimpleLog,
  obterMercadoria,
  obterMercadoriaKey,
  relatorioMercadorias,
  restaurarMercadoria,
  // updateAllSimilarMercs,
  updateSimilarMercsByIdList,
} from "../controllers/Mercadoria";
import { requiredRole } from "../middlewares/auth";
import { bodyParser } from "../middlewares/bodyParser";
import { criarMercadoriaSchema, updateMercadoriaSchema } from "@tauri-inventory/types";

const router = Router();

router.post("/", requiredRole(["gerente", "admin"]),bodyParser(criarMercadoriaSchema), criarMercadoria);
router.get("/", listarMercadorias);
router.get("/relatorio", relatorioMercadorias);
router.get("/simple/", listarMercadoriasSimple);
router.get("/simple/log", listarMercadoriasSimpleLog);
router.get("/:id", obterMercadoria);
router.get("/keys/listing", listarMercadoriaKey);
// Depois de `/keys/listing`: caso contrário "listing" seria lido como uma key.
router.get("/keys/:key", obterMercadoriaKey);
router.put("/:id", requiredRole(["gerente", "admin"])
,bodyParser(updateMercadoriaSchema)
, alterarMercadoria);
router.delete(
  "/:id",

  requiredRole(["gerente", "admin"]),
  deletarMercadoria,
);
router.post(
  "/:id/restore",
  requiredRole(["gerente", "admin"]),
  restaurarMercadoria,
);
router.get(
  "/similar/:key",

  requiredRole(["gerente", "admin"]),
  getAllSimilarMercs,
);

router.put(
  "/similar/:key",
  requiredRole(["gerente", "admin"]),
  updateSimilarMercsByIdList,
);
// router.put(
//   "/similar/all/:key",
//   requiredRole(["gerente", "admin"]),
//   updateAllSimilarMercs,
// );

export default router;
