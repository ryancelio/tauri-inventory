import { NextFunction, Request, Response } from "express";
import { Usuario } from "../../models/models";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { UsuarioLogado } from "@tauri-inventory/types";

/** The token is valid for 15 minutes, sliding on refresh. */
const IDLE_SESSION_SECONDS = 15 * 60;

/** No session may live longer than 8 hours, even if it is constantly used. */
const ABSOLUTE_SESSION_MS = 8 * 60 * 60 * 1000;

/**
 * Claims carried by the access JWT.
 *
 * `authTime` is the original login time and is preserved across refreshes so
 * the absolute 8 hour limit can be enforced without any server-side session
 * storage.
 */
interface SessionClaims extends UsuarioLogado {
  authTime: number;
  iat?: number;
  exp?: number;
}

function issueSessionToken(user: UsuarioLogado, authTimeMs: number, secret: string) {
  const now = Date.now();
  const absoluteExpiresAt = authTimeMs + ABSOLUTE_SESSION_MS;
  const expiresAt = Math.min(
    now + IDLE_SESSION_SECONDS * 1000,
    absoluteExpiresAt,
  );

  // Put `exp` directly in the payload (and sign without `expiresIn`) so the
  // token never overshoots the cap due to jsonwebtoken re-reading the clock.
  const expSeconds = Math.floor(expiresAt / 1000);
  const nowSeconds = Math.floor(now / 1000);
  if (expSeconds <= nowSeconds) return null;

  const payload: SessionClaims & { exp: number; iat: number } = {
    ...user,
    authTime: Math.floor(authTimeMs / 1000),
    iat: nowSeconds,
    exp: expSeconds,
  };

  const token = jwt.sign(payload, secret);

  return { token, expiresAt: expSeconds * 1000, sessionExpiresAt: absoluteExpiresAt };
}

function missingSecret(res: Response) {
  console.error("Invalid or missing JWT_SECRET varible in .env");
  return res.status(500).json({
    response: "Erro interno, entre em contato com um administrador",
  });
}

export const login = async (
  req: Request<{}, {}, { usuario: string; senha: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { usuario, senha } = req.body;
    const row = await Usuario.findOne({
      where: {
        usuario: usuario,
      },
      include: [{ association: "local" }],
    });

    if (!row)
      return res.status(400).json({ response: "Usuário ou Senha Inválidos." });
    const user = row;

    if (user && user.ativo === false) {
      return res.status(400).json({
        response: "Usuario desativado. Entre em contato com um administrador.",
      });
    }
    const matches = await bcrypt.compare(senha, user.senhaHash);

    if (!matches)
      return res.status(400).json({ response: "Usuário ou Senha Inválidos" });

    const payload: UsuarioLogado = {
      id: user.id,
      nome: user.nome,
      usuario: user.usuario,
      funcao: user.funcao,
      local: user.local as any,
    };

    const secret = process.env.JWT_SECRET;
    if (!secret || secret === "") return missingSecret(res);

    const session = issueSessionToken(payload, Date.now(), secret);
    if (!session) {
      return res.status(500).json({
        response: "Erro interno, entre em contato com um administrador",
      });
    }

    return res.status(200).json({
      ...session,
      user: payload,
    });
  } catch (e) {
    console.log("Erro: ", e);
    res.status(500).json({
      response: "Erro interno, entre em contato com um administrador",
    });
  }
};

/**
 * Issues a fresh access token for a still-valid session.
 *
 * This is deliberately stateless: the current access JWT is also the refresh
 * credential. The only thing preventing an endless session is the `authTime`
 * claim, copied from the old token into the new one.
 */
export const refresh = async (req: Request, res: Response) => {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret === "") return missingSecret(res);

    const claims = req.auth;
    if (!claims) {
      return res.status(401).json({
        response: "Sessão inválida, faça login novamente.",
        code: "INVALID_TOKEN",
      });
    }

    const authTimeMs =
      typeof claims.authTime === "number"
        ? claims.authTime * 1000
        : typeof claims.iat === "number"
          ? claims.iat * 1000
          : Date.now();

    if (Date.now() >= authTimeMs + ABSOLUTE_SESSION_MS) {
      return res.status(401).json({
        response: "Sessão expirada, faça login novamente.",
        code: "SESSION_EXPIRED",
      });
    }

    // Re-check the user on every refresh so a deactivated/deleted account
    // cannot keep extending its session, and so role/store changes propagate.
    const row = await Usuario.findByPk(claims.id, {
      include: [{ association: "local" }],
    });

    if (!row || row.ativo === false) {
      return res.status(401).json({
        response: "Sessão expirada, faça login novamente.",
        code: "SESSION_EXPIRED",
      });
    }

    const user: UsuarioLogado = {
      id: row.id,
      nome: row.nome,
      usuario: row.usuario,
      funcao: row.funcao,
      local: row.local as any,
    };

    const session = issueSessionToken(user, authTimeMs, secret);
    if (!session) {
      return res.status(401).json({
        response: "Sessão expirada, faça login novamente.",
        code: "SESSION_EXPIRED",
      });
    }

    return res.status(200).json({
      ...session,
      user,
    });
  } catch (e) {
    console.log("Erro: ", e);
    res.status(500).json({
      response: "Erro interno, entre em contato com um administrador",
    });
  }
};
