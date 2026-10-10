import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { createNoteSchema } from "../validate.js";

interface NoteRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
}

export const notesRouter = Router();

notesRouter.use(requireAuth);

notesRouter.get("/", async (req, res) => {
  const isAdmin = req.user!.role === "admin";
  const rows = isAdmin
    ? await query<NoteRow>("SELECT * FROM notes ORDER BY created_at DESC LIMIT 200")
    : await query<NoteRow>("SELECT * FROM notes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200", [
        req.user!.id,
      ]);
  res.json({ notes: rows });
});

notesRouter.post("/", async (req, res) => {
  const parsed = createNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.flatten() });
    return;
  }
  const rows = await query<NoteRow>(
    "INSERT INTO notes (user_id, title, content) VALUES ($1, $2, $3) RETURNING *",
    [req.user!.id, parsed.data.title, parsed.data.content ?? ""]
  );
  res.status(201).json({ note: rows[0] });
});

notesRouter.delete("/:id", async (req, res) => {
  const rows = await query<NoteRow>("SELECT * FROM notes WHERE id = $1", [req.params.id]);
  const note = rows[0];
  if (!note) {
    res.status(404).json({ error: "Note not found" });
    return;
  }
  const isOwner = note.user_id === req.user!.id;
  const isAdmin = req.user!.role === "admin";
  if (!isOwner && !isAdmin) {
    res.status(403).json({ error: "You can only delete your own notes" });
    return;
  }
  await query("DELETE FROM notes WHERE id = $1", [req.params.id]);
  res.status(204).send();
});
