import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { memberSchema, paginationSchema, projectSchema } from "../validate.js";
import { getProjectRole, requireProjectAccess } from "../permissions.js";
import { logActivity, notify } from "../activity.js";
import { emitToProject, removeFromProjectRoom } from "../realtime.js";

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

// List visible projects (admin sees all).
projectsRouter.get("/", async (req, res) => {
  const { page, limit } = paginationSchema.parse(req.query);
  const q = typeof req.query.q === "string" ? `%${req.query.q}%` : null;
  if (req.user!.role === "admin") {
    const rows = await query(
      `SELECT p.*, (SELECT count(*)::int FROM project_members m WHERE m.project_id = p.id) AS member_count
       FROM projects p ${q ? "WHERE p.name ILIKE $3" : ""} ORDER BY p.created_at DESC LIMIT $1 OFFSET $2`,
      q ? [limit, (page - 1) * limit, q] : [limit, (page - 1) * limit]
    );
    res.json({ projects: rows, page, limit });
    return;
  }
  const rows = await query(
    `SELECT p.* FROM projects p JOIN project_members m ON m.project_id = p.id
     WHERE m.user_id = $1 ${q ? "AND p.name ILIKE $4" : ""}
     ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`,
    q ? [req.user!.id, limit, (page - 1) * limit, q] : [req.user!.id, limit, (page - 1) * limit]
  );
  res.json({ projects: rows, page, limit });
});

projectsRouter.post("/", async (req, res) => {
  if (req.user!.role !== "admin" && req.user!.role !== "project_manager") {
    res.status(403).json({ error: "Only Admin or Project Manager can create projects" });
    return;
  }
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const rows = await query(
    "INSERT INTO projects (name, description, created_by) VALUES ($1, $2, $3) RETURNING *",
    [parsed.data.name, parsed.data.description, req.user!.id]
  );
  const project = rows[0] as { id: string };
  await query(
    "INSERT INTO project_members (project_id, user_id, project_role) VALUES ($1, $2, 'manager') ON CONFLICT DO NOTHING",
    [project.id, req.user!.id]
  );
  await logActivity({
    userId: req.user!.id,
    projectId: project.id,
    action: "project.created",
    entityType: "project",
    entityId: project.id,
    metadata: { name: parsed.data.name },
  });
  emitToProject(project.id, "project:created", rows[0]);
  res.status(201).json({ project: rows[0] });
});

projectsRouter.get("/:id", requireProjectAccess("read"), async (req, res) => {
  const rows = await query("SELECT * FROM projects WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json({ project: rows[0] });
});

projectsRouter.patch("/:id", requireProjectAccess("manage"), async (req, res) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const rows = await query(
    "UPDATE projects SET name = COALESCE($1, name), description = COALESCE($2, description), status = COALESCE($3, status), updated_at = now() WHERE id = $4 RETURNING *",
    [parsed.data.name ?? null, parsed.data.description ?? null, parsed.data.status ?? null, req.params.id]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  await logActivity({
    userId: req.user!.id,
    projectId: req.params.id,
    action: "project.updated",
    entityType: "project",
    entityId: req.params.id,
    metadata: parsed.data as Record<string, unknown>,
  });
  emitToProject(req.params.id, "project:updated", rows[0]);
  res.json({ project: rows[0] });
});

async function setStatus(reqId: string, userId: string, status: "active" | "archived", action: string) {
  const rows = await query("UPDATE projects SET status = $1, updated_at = now() WHERE id = $2 RETURNING *", [
    status,
    reqId,
  ]);
  if (rows.length > 0) {
    await logActivity({ userId, projectId: reqId, action, entityType: "project", entityId: reqId, metadata: { status } });
    emitToProject(reqId, "project:updated", rows[0]);
  }
  return rows[0];
}

projectsRouter.post("/:id/archive", requireProjectAccess("manage"), async (req, res) => {
  const project = await setStatus(req.params.id, req.user!.id, "archived", "project.archived");
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json({ project });
});

projectsRouter.post("/:id/unarchive", requireProjectAccess("manage"), async (req, res) => {
  const project = await setStatus(req.params.id, req.user!.id, "active", "project.unarchived");
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json({ project });
});

projectsRouter.delete("/:id", requireProjectAccess("manage"), async (req, res) => {
  if (req.user!.role !== "admin") {
    res.status(403).json({ error: "Only Admin can delete projects" });
    return;
  }
  emitToProject(req.params.id, "project:deleted", { id: req.params.id });
  await query("DELETE FROM projects WHERE id = $1", [req.params.id]);
  res.status(204).send();
});

// ---- Team members ----
projectsRouter.get("/:id/members", requireProjectAccess("read"), async (req, res) => {
  const rows = await query(
    `SELECT m.project_role, u.id, u.email, u.name, u.role AS global_role
     FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = $1`,
    [req.params.id]
  );
  res.json({ members: rows });
});

projectsRouter.post("/:id/members", requireProjectAccess("members"), async (req, res) => {
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const target = await query("SELECT id FROM users WHERE id = $1 AND is_active = TRUE", [parsed.data.user_id]);
  if (target.length === 0) {
    res.status(404).json({ error: "User not found or deactivated" });
    return;
  }
  await query(
    `INSERT INTO project_members (project_id, user_id, project_role) VALUES ($1, $2, $3)
     ON CONFLICT (project_id, user_id) DO UPDATE SET project_role = EXCLUDED.project_role`,
    [req.params.id, parsed.data.user_id, parsed.data.project_role]
  );
  await logActivity({
    userId: req.user!.id,
    projectId: req.params.id,
    action: "member.added",
    entityType: "project_member",
    entityId: parsed.data.user_id,
    metadata: { project_role: parsed.data.project_role },
  });
  await notify({
    userId: parsed.data.user_id,
    type: "membership",
    entityType: "project",
    entityId: req.params.id,
    projectId: req.params.id,
  });
  emitToProject(req.params.id, "member:changed", parsed.data);
  res.status(201).json({ member: parsed.data });
});

projectsRouter.delete("/:id/members/:userId", requireProjectAccess("members"), async (req, res) => {
  await query("DELETE FROM project_members WHERE project_id = $1 AND user_id = $2", [
    req.params.id,
    req.params.userId,
  ]);
  await removeFromProjectRoom(req.params.id, req.params.userId);
  await logActivity({
    userId: req.user!.id,
    projectId: req.params.id,
    action: "member.removed",
    entityType: "project_member",
    entityId: req.params.userId,
    metadata: {},
  });
  emitToProject(req.params.id, "member:changed", { user_id: req.params.userId, removed: true });
  res.status(204).send();
});

export { getProjectRole };
