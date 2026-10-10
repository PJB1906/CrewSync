import { query } from "./db.js";
import { emitToProject, emitToUser } from "./realtime.js";

export async function logActivity(params: {
  userId: string | null;
  projectId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}) {
  const rows = await query<{ id: string }>(
    `INSERT INTO activity_logs (user_id, project_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      params.userId,
      params.projectId,
      params.action,
      params.entityType,
      params.entityId,
      JSON.stringify(params.metadata ?? {}),
    ]
  );
  const entry = { id: rows[0].id, ...params };
  if (params.projectId) emitToProject(params.projectId, "activity:new", entry);
  return entry;
}

export async function notify(params: {
  userId: string;
  type: "assignment" | "status" | "mention" | "membership" | "comment";
  entityType: string;
  entityId: string;
  projectId: string | null;
}) {
  const rows = await query(
    `INSERT INTO notifications (user_id, type, entity_type, entity_id, project_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [params.userId, params.type, params.entityType, params.entityId, params.projectId]
  );
  emitToUser(params.userId, "notification:new", rows[0]);
  return rows[0];
}

/** Extract @email mentions from a text body. */
export function extractMentions(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(/@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) {
    out.add(m[1].toLowerCase());
  }
  return [...out];
}
