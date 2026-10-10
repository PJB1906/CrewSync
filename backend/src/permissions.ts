import type { NextFunction, Request, Response } from "express";
import { query } from "./db.js";
import type { AuthUser } from "./auth.js";

export type ProjectRole = "manager" | "member" | "viewer";

export async function getProjectRole(projectId: string, userId: string): Promise<ProjectRole | null> {
  const rows = await query<{ project_role: ProjectRole }>(
    "SELECT project_role FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId]
  );
  return rows[0]?.project_role ?? null;
}

export async function isProjectMember(projectId: string, userId: string): Promise<boolean> {
  return (await getProjectRole(projectId, userId)) !== null;
}

/** Pure helpers — also unit-tested without a DB. */
export function canManageProject(globalRole: string, projectRole: ProjectRole | null): boolean {
  if (globalRole === "admin") return true;
  return projectRole === "manager";
}

export function canManageMembers(globalRole: string, projectRole: ProjectRole | null): boolean {
  return canManageProject(globalRole, projectRole);
}

export function canWriteTask(
  globalRole: string,
  projectRole: ProjectRole | null,
  opts: { isAssignee: boolean; isCreator: boolean }
): boolean {
  if (globalRole === "admin" || projectRole === "manager") return true;
  if (projectRole === "member") return opts.isAssignee || opts.isCreator;
  return false;
}

export function canReadProject(globalRole: string, projectRole: ProjectRole | null): boolean {
  if (globalRole === "admin") return true;
  return projectRole !== null;
}

/** Express middleware: loads membership for :id project routes. */
export function requireProjectAccess(min: "read" | "manage" | "members") {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user as AuthUser;
    const projectId = req.params.id ?? req.params.projectId;
    if (!projectId) {
      res.status(400).json({ error: "Missing project id" });
      return;
    }
    const role = await getProjectRole(projectId, user.id);
    const ok =
      min === "read"
        ? canReadProject(user.role, role)
        : canManageProject(user.role, role);
    if (!ok) {
      res.status(user.role === "viewer" || role ? 403 : 404).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}
