import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { getProjectRole } from "../permissions.js";
import { paginationSchema } from "../validate.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res) => {
  const { page, limit } = paginationSchema.parse(req.query);
  const unreadOnly = req.query.unread === "true";
  const rows = await query(
    `SELECT * FROM notifications WHERE user_id = $1 ${unreadOnly ? "AND is_read = FALSE" : ""}
     ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [req.user!.id, limit, (page - 1) * limit]
  );
  const count = await query("SELECT count(*)::int AS c FROM notifications WHERE user_id = $1 AND is_read = FALSE", [
    req.user!.id,
  ]);
  res.json({ notifications: rows, unread: (count[0] as { c: number }).c, page, limit });
});

notificationsRouter.patch("/:id/read", async (req, res) => {
  const rows = await query(
    "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING *",
    [req.params.id, req.user!.id]
  );
  if (rows.length === 0) {
    res.status(404).json({ error: "Notification not found" });
    return;
  }
  res.json({ notification: rows[0] });
});

notificationsRouter.post("/read-all", async (req, res) => {
  await query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1", [req.user!.id]);
  res.json({ ok: true });
});

export const activityRouter = Router();
activityRouter.use(requireAuth);

activityRouter.get("/projects/:projectId/activity", async (req, res) => {
  const role = await getProjectRole(req.params.projectId, req.user!.id);
  if (req.user!.role !== "admin" && !role) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const { page, limit } = paginationSchema.parse(req.query);
  const rows = await query(
    `SELECT a.*, u.name AS user_name FROM activity_logs a LEFT JOIN users u ON u.id = a.user_id
     WHERE a.project_id = $1 ORDER BY a.created_at DESC LIMIT $2 OFFSET $3`,
    [req.params.projectId, limit, (page - 1) * limit]
  );
  res.json({ activity: rows, page, limit });
});
