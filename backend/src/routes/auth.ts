import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { signToken } from "../auth.js";
import { loginSchema, registerSchema } from "../validate.js";
import { FailureLimiter } from "../rateLimit.js";

const WINDOW_MS = 15 * 60 * 1000;
const perAccount = new FailureLimiter(5, WINDOW_MS); // one address guessing one account
const perAddress = new FailureLimiter(50, WINDOW_MS); // one address trying many accounts

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  is_active: boolean;
}

const PUBLIC = "id, email, name, role, is_active, created_at";

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  // Self-registration never grants admin: fixed to team_member.
  const { email, password, name } = parsed.data;
  const existing = await query<UserRow>("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
  if (existing.length > 0) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }
  const hash = await bcrypt.hash(password, 10);
  const rows = await query<UserRow>(
    `INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'team_member')
     RETURNING ${PUBLIC}`,
    [email.toLowerCase(), hash, name]
  );
  const user = rows[0];
  const token = signToken({ id: user.id, email: user.email, role: user.role as never });
  res.status(201).json({ token, user });
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const { email, password } = parsed.data;
  const address = req.ip ?? "unknown";
  const account = `${address}|${email.toLowerCase()}`;
  if (perAccount.isBlocked(account) || perAddress.isBlocked(address)) {
    res.status(429).json({ error: "Too many failed attempts. Try again in 15 minutes." });
    return;
  }
  perAccount.record(account);
  perAddress.record(address);
  const rows = await query<UserRow>("SELECT * FROM users WHERE email = $1", [email.toLowerCase()]);
  const user = rows[0];
  if (!user || user.is_active === false) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  perAccount.clear(account);
  perAddress.forgive(address);
  const token = signToken({ id: user.id, email: user.email, role: user.role as never });
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, is_active: user.is_active },
  });
});
