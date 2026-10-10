import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { getProjectRole, canWriteTask, canManageProject } from "../permissions.js";
import { paginationSchema, taskCreateSchema, taskUpdateSchema } from "../validate.js";
import { extractMentions, logActivity, notify } from "../activity.js";
import { emitToProject } from "../realtime.js";

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

async function mustBeMember(projectId: string, userId: string) {
  const role = await getProjectRole(projectId, userId);
  return role;
}

// List tasks in a project with pagination + filters.
tasksRouter.get("/projects/:projectId/tasks", async (req, res) => {
  const role = await mustBeMember(req.params.projectId, req.user!.id);
  if (req.user!.role !== "admin" && !role) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const { page, limit } = paginationSchema.parse(req.query);
  const status = typeof req.query.status === "string" ? req.query.status : null;
  const assignee = typeof req.query.assignee === "string" ? req.query.assignee : null;
  const conds = ["t.project_id = $1"];
  const vals: unknown[] = [req.params.projectId];
  let i = 2;
  if (status) {
    conds.push(`t.status = $${i++}`);
    vals.push(status);
  }
  if (assignee) {
    conds.push(`t.assignee_id = $${i++}`);
    vals.push(assignee);
  }
  vals.push(limit, (page - 1) * limit);
  const rows = await query(
    `SELECT t.*, u.name AS assignee_name, u.email AS assignee_email, c.name AS creator_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     LEFT JOIN users c ON c.id = t.created_by
     WHERE ${conds.join(" AND ")}
     ORDER BY t.updated_at DESC LIMIT $${i++} OFFSET $${i++}`,
    vals
  );
  res.json({ tasks: rows, page, limit });
});

tasksRouter.post("/projects/:projectId/tasks", async (req, res) => {
  const role = await mustBeMember(req.params.projectId, req.user!.id);
  if (!canWriteTask(req.user!.role, role, { isAssignee: true, isCreator: true }) && role !== "manager") {
    // Members can create (they become creator); viewers cannot.
    if (req.user!.role !== "admin" && role !== "member") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
  }
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  if (parsed.data.assignee_id) {
    const m = await getProjectRole(req.params.projectId, parsed.data.assignee_id);
    if (!m) {
      res.status(400).json({ error: "Assignee must be a project member" });
      return;
    }
  }
  const rows = await query(
    `INSERT INTO tasks (project_id, title, description, status, assignee_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [
      req.params.projectId,
      parsed.data.title,
      parsed.data.description,
      parsed.data.status,
      parsed.data.assignee_id ?? null,
      req.user!.id,
    ]
  );
  const task = rows[0] as { id: string; assignee_id: string | null };
  await logActivity({
    userId: req.user!.id,
    projectId: req.params.projectId,
    action: "task.created",
    entityType: "task",
    entityId: task.id,
    metadata: { title: parsed.data.title },
  });
  if (task.assignee_id && task.assignee_id !== req.user!.id) {
    await notify({
      userId: task.assignee_id,
      type: "assignment",
      entityType: "task",
      entityId: task.id,
      projectId: req.params.projectId,
    });
  }
  const fullTask = await query(
    `SELECT t.*, u.name AS assignee_name, u.email AS assignee_email, c.name AS creator_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     LEFT JOIN users c ON c.id = t.created_by
     WHERE t.id = $1`,
    [task.id]
  );
  const taskToEmit = fullTask[0] ?? rows[0];
  emitToProject(req.params.projectId, "task:created", taskToEmit);
  res.status(201).json({ task: taskToEmit });
});

tasksRouter.get("/tasks/:taskId", async (req, res) => {
  const rows = await query(
    `SELECT t.*, u.name AS assignee_name, u.email AS assignee_email, c.name AS creator_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     LEFT JOIN users c ON c.id = t.created_by
     WHERE t.id = $1`,
    [req.params.taskId]
  );
  const task = rows[0] as { project_id: string } | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const role = await mustBeMember(task.project_id, req.user!.id);
  if (req.user!.role !== "admin" && !role) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  res.json({ task: rows[0] });
});

// Optimistic-locking update: client must send current version; stale → 409.
tasksRouter.patch("/tasks/:taskId", async (req, res) => {
  const parsed = taskUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const cur = await query("SELECT * FROM tasks WHERE id = $1", [req.params.taskId]);
  const task = cur[0] as
    | { id: string; project_id: string; assignee_id: string | null; created_by: string | null; version: number; status: string }
    | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const role = await mustBeMember(task.project_id, req.user!.id);
  const can = canWriteTask(req.user!.role, role, {
    isAssignee: task.assignee_id === req.user!.id,
    isCreator: task.created_by === req.user!.id,
  });
  if (!can) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (parsed.data.version !== task.version) {
    res.status(409).json({ error: "Version conflict — reload the latest task and retry", current: task });
    return;
  }
  if (parsed.data.assignee_id) {
    const m = await getProjectRole(task.project_id, parsed.data.assignee_id);
    if (!m) {
      res.status(400).json({ error: "Assignee must be a project member" });
      return;
    }
  }
  const rows = await query(
    `UPDATE tasks SET title = COALESCE($1, title), description = COALESCE($2, description),
      status = COALESCE($3, status), assignee_id = COALESCE($4, assignee_id),
      version = version + 1, updated_at = now()
     WHERE id = $5 AND version = $6 RETURNING *`,
    [
      parsed.data.title ?? null,
      parsed.data.description ?? null,
      parsed.data.status ?? null,
      parsed.data.assignee_id ?? null,
      req.params.taskId,
      parsed.data.version,
    ]
  );
  if (rows.length === 0) {
    const latest = (await query("SELECT * FROM tasks WHERE id = $1", [req.params.taskId]))[0];
    res.status(409).json({ error: "Version conflict — reload the latest task and retry", current: latest });
    return;
  }
  const updated = rows[0] as { id: string; status: string; assignee_id: string | null };
  const changedStatus = parsed.data.status && parsed.data.status !== task.status;
  await logActivity({
    userId: req.user!.id,
    projectId: task.project_id,
    action: changedStatus ? "task.status_changed" : "task.updated",
    entityType: "task",
    entityId: task.id,
    metadata: { version: parsed.data.version, status: updated.status },
  });
  if (parsed.data.assignee_id && parsed.data.assignee_id !== task.assignee_id) {
    await logActivity({
      userId: req.user!.id,
      projectId: task.project_id,
      action: "task.assigned",
      entityType: "task",
      entityId: task.id,
      metadata: { assignee_id: parsed.data.assignee_id },
    });
    await notify({
      userId: parsed.data.assignee_id,
      type: "assignment",
      entityType: "task",
      entityId: task.id,
      projectId: task.project_id,
    });
  }
  if (changedStatus && updated.assignee_id && updated.assignee_id !== req.user!.id) {
    await notify({
      userId: updated.assignee_id,
      type: "status",
      entityType: "task",
      entityId: task.id,
      projectId: task.project_id,
    });
  }
  const fullUpdated = await query(
    `SELECT t.*, u.name AS assignee_name, u.email AS assignee_email, c.name AS creator_name
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     LEFT JOIN users c ON c.id = t.created_by
     WHERE t.id = $1`,
    [req.params.taskId]
  );
  const taskToEmit = fullUpdated[0] ?? rows[0];
  emitToProject(task.project_id, "task:updated", taskToEmit);
  res.json({ task: taskToEmit });
});

tasksRouter.delete("/tasks/:taskId", async (req, res) => {
  const cur = await query("SELECT * FROM tasks WHERE id = $1", [req.params.taskId]);
  const task = cur[0] as { project_id: string } | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const role = await mustBeMember(task.project_id, req.user!.id);
  if (!canManageProject(req.user!.role, role)) {
    res.status(403).json({ error: "Only managers or admins can delete tasks" });
    return;
  }
  await query("DELETE FROM tasks WHERE id = $1", [req.params.taskId]);
  await logActivity({
    userId: req.user!.id,
    projectId: task.project_id,
    action: "task.deleted",
    entityType: "task",
    entityId: req.params.taskId,
    metadata: {},
  });
  emitToProject(task.project_id, "task:deleted", { id: req.params.taskId });
  res.status(204).send();
});

export { extractMentions };
