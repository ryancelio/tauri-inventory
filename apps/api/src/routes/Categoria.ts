import { Router } from "express";
import {
  alterarCategoria,
  criarCategoria,
  deletarCategoria,
  deleteReassignCategoria,
  getCatMercCount,
  listarCategorias,
  restaurarCategoria,
} from "../controllers/Categoria";
import { requiredRole } from "../middlewares/auth";

const router = Router();

router.post("/", criarCategoria);
router.get("/", listarCategorias);
router.put("/:id", alterarCategoria);
router.delete("/:id", requiredRole(["admin", "gerente"]), deletarCategoria);
router.post(
  "/:id/restore",
  requiredRole(["admin", "gerente"]),
  restaurarCategoria,
);
router.delete("/:oldCatId/reassign/:newCatId", deleteReassignCategoria);
router.get("/:id/mercadorias/count", getCatMercCount);

export default router;
