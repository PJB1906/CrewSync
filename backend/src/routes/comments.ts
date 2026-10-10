import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { commentSchema, paginationSchema } from "../validate.js";
import { getProjectRole } from "../permissions.js";
import { extractMentions, logActivity, notify } from "../activity.js";
import { emitToProject } from "../realtime.js";

export const commentsRouter = Router();
commentsRouter.use(requireAuth);

commentsRouter.get("/tasks/:taskId/comments", async (req, res) => {
  const tasks = await query("SELECT project_id FROM tasks WHERE id = $1", [req.params.taskId]);
  const task = tasks[0] as { project_id: string } | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const role = await getProjectRole(task.project_id, req.user!.id);
  if (req.user!.role !== "admin" && !role) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const { page, limit } = paginationSchema.parse(req.query);
  const rows = await query(
    `SELECT c.*, u.name AS author_name FROM comments c LEFT JOIN users u ON u.id = c.author_id
     WHERE c.task_id = $1 ORDER BY c.created_at ASC LIMIT $2 OFFSET $3`,
    [req.params.taskId, limit, (page - 1) * limit]
  );
  res.json({ comments: rows, page, limit });
});

commentsRouter.post("/tasks/:taskId/comments", async (req, res) => {
  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const tasks = await query("SELECT * FROM tasks WHERE id = $1", [req.params.taskId]);
  const task = tasks[0] as { id: string; project_id: string; assignee_id: string | null } | undefined;
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  const role = await getProjectRole(task.project_id, req.user!.id);
  if (req.user!.role !== "admin" && !role) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  if (req.user!.role === "viewer" && role === "viewer") {
    res.status(403).json({ error: "Viewers cannot comment" });
    return;
  }
  const rows = await query(
    "INSERT INTO comments (task_id, author_id, body) VALUES ($1, $2, $3) RETURNING *",
    [req.params.taskId, req.user!.id, parsed.data.body]
  );
  await logActivity({
    userId: req.user!.id,
    projectId: task.project_id,
    action: "comment.added",
    entityType: "comment",
    entityId: (rows[0] as { id: string }).id,
    metadata: { task_id: task.id },
  });
  // Notify assignee + mentioned users.
  const mentionedEmails = new Set(extractMentions(parsed.data.body));
  const recipients = new Map<string, "mention" | "comment">();
  if (task.assignee_id && task.assignee_id !== req.user!.id) {
    recipients.set(task.assignee_id, "comment");
  }
  for (const email of mentionedEmails) {
    const u = await query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
    const id = u[0]?.id;
    if (id && id !== req.user!.id) recipients.set(id, "mention");
  }
  for (const [id, type] of recipients) {
    await notify({ userId: id, type, entityType: "task", entityId: task.id, projectId: task.project_id });
  }
  emitToProject(task.project_id, "comment:added", rows[0]);
  res.status(201).json({ comment: rows[0] });
});

commentsRouter.delete("/comments/:commentId", async (req, res) => {
  const rows = await query(
    `SELECT c.*, t.project_id FROM comments c JOIN tasks t ON t.id = c.task_id WHERE c.id = $1`,
    [req.params.commentId]
  );
  const c = rows[0] as { author_id: string | null; project_id: string } | undefined;
  if (!c) {
    res.status(404).json({ error: "Comment not found" });
    return;
  }
  const role = await getProjectRole(c.project_id, req.user!.id);
  const isAuthor = c.author_id === req.user!.id;
  const isManager = req.user!.role === "admin" || role === "manager";
  if (!isAuthor && !isManager) {
    res.status(403).json({ error: "Only the author or a manager can delete comments" });
    return;
  }
  await query("DELETE FROM comments WHERE id = $1", [req.params.commentId]);
  emitToProject(c.project_id, "comment:deleted", { id: req.params.commentId });
  res.status(204).send();
});
