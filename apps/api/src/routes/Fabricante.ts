import { Router } from "express";
import {
  criarFabricante,
  listarFabricantes,
  alterarFabricante,
  deletarFabricante,
  obterContagemMercadorias,
  reassignFabricante,
  cascadeFabDelete,
  restaurarFabricante,
} from "../controllers/Fabricante";
import { requiredRole } from "../middlewares/auth";

const router = Router();

router.post("/", criarFabricante);
router.get("/", listarFabricantes);
router.get("/:id/mercadorias/count", obterContagemMercadorias);
router.delete("/:oldFabId/reassign/:newFabId", reassignFabricante);
router.delete("/:id/cascade", cascadeFabDelete);
router.put("/:id", alterarFabricante);
router.delete("/:id", requiredRole(["admin", "gerente"]), deletarFabricante);
router.post(
  "/:id/restore",
  requiredRole(["admin", "gerente"]),
  restaurarFabricante,
);

export default router;
