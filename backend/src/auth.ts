import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { query } from "./db.js";

export type GlobalRole = "admin" | "project_manager" | "team_member" | "viewer" | "user";

export interface AuthUser {
  id: string;
  email: string;
  role: GlobalRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function getSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET is not set");
  return s;
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    getSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN ?? "7d" } as jwt.SignOptions
  );
}

export function verifyToken(token: string): AuthUser {
  const payload = jwt.verify(token, getSecret()) as {
    sub: string;
    email: string;
    role: GlobalRole;
  };
  return { id: payload.sub, email: payload.email, role: payload.role };
}

/** Current account state from the database, or null if missing or deactivated. */
export async function loadActiveUser(id: string): Promise<AuthUser | null> {
  const rows = await query<AuthUser>(
    "SELECT id, email, role FROM users WHERE id = $1 AND is_active = TRUE",
    [id]
  );
  return rows[0] ?? null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }
  let claims: AuthUser;
  try {
    claims = verifyToken(header.slice("Bearer ".length));
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }
  try {
    // The token only proves identity. Role and active state come from the database.
    const user = await loadActiveUser(claims.id);
    if (!user) {
      res.status(401).json({ error: "Invalid or expired token" });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}
