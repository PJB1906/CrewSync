import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(120),
  role: z.enum(["admin", "project_manager", "team_member", "viewer"]).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
});

export const createNoteSchema = z.object({
  title: z.string().min(1).max(120),
  content: z.string().max(5000).default(""),
});

export const createUserSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(120),
  role: z.enum(["admin", "project_manager", "team_member", "viewer"]),
});

export const updateUserSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  role: z.enum(["admin", "project_manager", "team_member", "viewer"]).optional(),
  is_active: z.boolean().optional(),
});

export const projectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(5000).default(""),
  status: z.enum(["active", "archived"]).optional(),
});

export const memberSchema = z.object({
  user_id: z.string().uuid(),
  project_role: z.enum(["manager", "member", "viewer"]),
});

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(5000).default(""),
  status: z.enum(["todo", "in_progress", "done"]).default("todo"),
  assignee_id: z.string().uuid().nullable().optional(),
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(5000).optional(),
  status: z.enum(["todo", "in_progress", "done"]).optional(),
  assignee_id: z.string().uuid().nullable().optional(),
  version: z.number().int().min(1),
});

export const commentSchema = z.object({
  body: z.string().min(1).max(5000),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
