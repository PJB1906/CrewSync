import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { disconnectUser } from "../realtime.js";
import { createUserSchema, paginationSchema, updateUserSchema } from "../validate.js";

const PUBLIC = "id, email, name, role, is_active, created_at";

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get("/lookup", async (req, res) => {
  // The directory exists for adding members, so only people who can do that see it.
  if (req.user!.role !== "admin" && req.user!.role !== "project_manager") {
    const managed = await query(
      "SELECT 1 FROM project_members WHERE user_id = $1 AND project_role = 'manager' LIMIT 1",
      [req.user!.id]
    );
    if (managed.length === 0) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
  }
  const rows = await query(
    "SELECT id, email, name, role FROM users WHERE is_active = TRUE ORDER BY name ASC"
  );
  res.json({ users: rows });
});

usersRouter.get("/", requireAdmin, async (req, res) => {
  const { page, limit } = paginationSchema.parse(req.query);
  const rows = await query(
    `SELECT ${PUBLIC} FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [limit, (page - 1) * limit]
  );
  res.json({ users: rows, page, limit });
});

usersRouter.post("/", requireAdmin, async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const { email, password, name, role } = parsed.data;
  const existing = await query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
  if (existing.length > 0) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }
  const hash = await bcrypt.hash(password, 10);
  const rows = await query(
    `INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4) RETURNING ${PUBLIC}`,
    [email.toLowerCase(), hash, name, role]
  );
  res.status(201).json({ user: rows[0] });
});

usersRouter.patch("/:id", requireAdmin, async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const sets: string[] = [];
  const vals: unknown[] = [];
  let i = 1;
  for (const [k, v] of Object.entries(parsed.data)) {
    sets.push(`${k} = $${i++}`);
    vals.push(v);
  }
  if (sets.length === 0) {
    res.status(400).json({ error: "Nothing to update" });
    return;
  }
  vals.push(req.params.id);
  const rows = await query(
    `UPDATE users SET ${sets.join(", ")}, updated_at = now() WHERE id = $${i} RETURNING ${PUBLIC}`,
    vals
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (parsed.data.is_active === false || parsed.data.role !== undefined) {
    disconnectUser(req.params.id);
  }
  res.json({ user: rows[0] });
});
