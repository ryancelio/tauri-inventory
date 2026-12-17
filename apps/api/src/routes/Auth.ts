import { Router } from "express";
import { login, refresh } from "../controllers/contas/auth";
import { requiresAuth } from "../middlewares/auth";

const router = Router();

router.post("/login", login);
router.post("/refresh", requiresAuth, refresh);

export default router;
