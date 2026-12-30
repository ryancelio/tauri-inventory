import { Router } from "express";
import {
  alterarGrupo,
  criarGrupo,
  deletarGrupo,
  listarGrupos,
  restaurarGrupo,
} from "../controllers/Grupo";
import { requiredRole } from "../middlewares/auth";

const router = Router();

router.post("/", criarGrupo);
router.get("/", listarGrupos);
router.put("/:id", alterarGrupo);
router.delete("/:id", requiredRole(["admin", "gerente"]), deletarGrupo);
router.post(
  "/:id/restore",
  requiredRole(["admin", "gerente"]),
  restaurarGrupo,
);

export default router;
