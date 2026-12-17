import { NextFunction, Request, Response } from "express";
import jwt, { TokenExpiredError } from "jsonwebtoken";
import { IUsuario } from "@tauri-inventory/types";

/** Claims attached to every access token. */
export interface SessionClaims extends IUsuario {
  /** Original login time (seconds since epoch), preserved on refresh. */
  authTime?: number;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: IUsuario;
      auth?: SessionClaims;
    }
  }
}

export function requiresAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      response: "Acesso negado. Token não fornecido",
      code: "INVALID_TOKEN",
    });
    // TODO - LOG
  }
  const token = authHeader.split(" ")[1];

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("Internal server error");
    const decoded = jwt.verify(token, secret) as SessionClaims;

    // Tokens issued before expiry was introduced have no `exp` and would
    // otherwise stay valid forever. Reject them so every session has a bound.
    if (typeof decoded.exp !== "number") {
      return res.status(401).json({
        response: "Sessão inválida, faça login novamente.",
        code: "INVALID_TOKEN",
      });
    }

    req.user = decoded;
    req.auth = decoded;
    next();
  } catch (e) {
    const expired = e instanceof TokenExpiredError;
    return res.status(401).json({
      response: expired
        ? "Sessão expirada, faça login novamente."
        : "Sessão expirada, ou token inválido.",
      code: expired ? "SESSION_EXPIRED" : "INVALID_TOKEN",
    });
  }
}

export const requiredRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ response: "Não autenticado" });

    if (!allowedRoles.includes(req.user.funcao)) {
      return res
        .status(403)
        .json({ response: "Acesso negado: Permissão insuficiente" });
    }
    next();
  };
};
