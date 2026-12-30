import { Router } from "express";
import {
  alterarUsuario,
  criarUsuario,
  desativarUsuario,
  listarUsuarios,
  restaurarUsuario,
} from "../controllers/Usuarios";
import { requiredRole, requiresAuth } from "../middlewares/auth";

const router = Router();

// Keep auth attached to the router itself so reusing it can never expose the
// role-guarded routes without an authenticated req.user.
router.use(requiresAuth);

router.get("/", listarUsuarios);
router.post("/", requiredRole(["admin", "gerente"]), criarUsuario);
router.put("/:id", requiredRole(["admin", "gerente"]), alterarUsuario);
router.delete("/:id", requiredRole(["admin", "gerente"]), desativarUsuario);
router.post("/:id/restore", requiredRole(["admin", "gerente"]), restaurarUsuario);

export default router;
