export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type GlobalRole = "admin" | "project_manager" | "team_member" | "viewer" | "user";

export interface User {
  id: string;
  email: string;
  name: string;
  role: GlobalRole;
  is_active?: boolean;
}

export interface Note {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: "active" | "archived";
  created_by: string | null;
  created_at: string;
  updated_at: string;
  member_count?: number;
}

export interface Member {
  id: string;
  email: string;
  name: string;
  global_role: string;
  project_role: "manager" | "member" | "viewer";
}

export interface Task {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done";
  assignee_id: string | null;
  assignee_name?: string;
  assignee_email?: string;
  created_by: string | null;
  creator_name?: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: string;
  task_id: string;
  author_id: string | null;
  author_name?: string;
  body: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  entity_type: string;
  entity_id: string;
  project_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ActivityEntry {
  id: string;
  user_id: string | null;
  user_name?: string;
  project_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("neostats_token");
}

export function getTokenRaw(): string | null {
  return getToken();
}

export function setSession(token: string, user: User) {
  localStorage.setItem("neostats_token", token);
  localStorage.setItem("neostats_user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("neostats_token");
  localStorage.removeItem("neostats_user");
}

export function getSessionUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("neostats_user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  current?: unknown;
  constructor(status: number, message: string, current?: unknown) {
    super(message);
    this.status = status;
    this.current = current;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const b = body as { error?: string; current?: unknown };
    throw new ApiError(res.status, b.error ?? `Request failed (${res.status})`, b.current);
  }
  return body as T;
}

export const api = {
  health: () => request<{ ok: boolean; db: boolean }>("/api/health"),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, name: string) =>
    request<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),
  // Notes demo (legacy)
  listNotes: () => request<{ notes: Note[] }>("/api/notes"),
  createNote: (title: string, content: string) =>
    request<{ note: Note }>("/api/notes", {
      method: "POST",
      body: JSON.stringify({ title, content }),
    }),
  deleteNote: (id: string) => request<void>(`/api/notes/${id}`, { method: "DELETE" }),
  // Users (admin & lookup)
  listUsers: () => request<{ users: User[] }>("/api/users"),
  lookupUsers: () => request<{ users: User[] }>("/api/users/lookup"),
  createUser: (email: string, password: string, name: string, role: string) =>
    request<{ user: User }>("/api/users", {
      method: "POST",
      body: JSON.stringify({ email, password, name, role }),
    }),
  updateUser: (id: string, patch: Partial<User>) =>
    request<{ user: User }>(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  // Projects
  listProjects: () => request<{ projects: Project[] }>("/api/projects"),
  createProject: (name: string, description: string) =>
    request<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    }),
  getProject: (id: string) => request<{ project: Project }>(`/api/projects/${id}`),
  updateProject: (id: string, patch: { name?: string; description?: string; status?: "active" | "archived" }) =>
    request<{ project: Project }>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  archiveProject: (id: string) =>
    request<{ project: Project }>(`/api/projects/${id}/archive`, { method: "POST" }),
  unarchiveProject: (id: string) =>
    request<{ project: Project }>(`/api/projects/${id}/unarchive`, { method: "POST" }),
  deleteProject: (id: string) => request<void>(`/api/projects/${id}`, { method: "DELETE" }),
  listMembers: (id: string) => request<{ members: Member[] }>(`/api/projects/${id}/members`),
  addMember: (id: string, user_id: string, project_role: string) =>
    request(`/api/projects/${id}/members`, {
      method: "POST",
      body: JSON.stringify({ user_id, project_role }),
    }),
  removeMember: (id: string, userId: string) =>
    request<void>(`/api/projects/${id}/members/${userId}`, { method: "DELETE" }),
  // Tasks
  listTasks: (projectId: string, params?: { status?: string; assignee?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString();
    return request<{ tasks: Task[] }>(`/api/projects/${projectId}/tasks${q ? `?${q}` : ""}`);
  },
  createTask: (projectId: string, data: Partial<Task>) =>
    request<{ task: Task }>(`/api/projects/${projectId}/tasks`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getTask: (taskId: string) => request<{ task: Task }>(`/api/tasks/${taskId}`),
  updateTask: (taskId: string, data: Partial<Task> & { version: number }) =>
    request<{ task: Task }>(`/api/tasks/${taskId}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteTask: (taskId: string) => request<void>(`/api/tasks/${taskId}`, { method: "DELETE" }),
  // Comments
  listComments: (taskId: string) => request<{ comments: Comment[] }>(`/api/tasks/${taskId}/comments`),
  addComment: (taskId: string, body: string) =>
    request<{ comment: Comment }>(`/api/tasks/${taskId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  deleteComment: (commentId: string) =>
    request<void>(`/api/comments/${commentId}`, { method: "DELETE" }),
  // Activity + notifications
  getActivity: (projectId: string) =>
    request<{ activity: ActivityEntry[] }>(`/api/projects/${projectId}/activity`),
  listNotifications: (unreadOnly = false) =>
    request<{ notifications: Notification[]; unread: number }>(
      `/api/notifications${unreadOnly ? "?unread=true" : ""}`
    ),
  markRead: (id: string) => request(`/api/notifications/${id}/read`, { method: "PATCH" }),
  markAllRead: () => request(`/api/notifications/read-all`, { method: "POST" }),
};
