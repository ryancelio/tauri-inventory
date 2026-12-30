import { Router } from "express";
import {
  alterarAtributo,
  criarAtributo,
  deletarAtributo,
  listarAtributos,
  restaurarAtributo,
} from "../controllers/Atributo";
import { requiredRole } from "../middlewares/auth";

const router = Router();

router.get("/", listarAtributos);
router.post("/", criarAtributo);
router.put("/:id", alterarAtributo);
router.delete("/:id", requiredRole(["admin", "gerente"]), deletarAtributo);
router.post(
  "/:id/restore",
  requiredRole(["admin", "gerente"]),
  restaurarAtributo,
);

export default router;
