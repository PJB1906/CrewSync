"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, api, type Comment, type Task } from "@/lib/api";
import { getSocket } from "@/lib/socket";

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Task["status"]>("todo");
  const [body, setBody] = useState("");
  const [conflict, setConflict] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api.getTask(id), api.listComments(id)]);
      setTask(t.task);
      setTitle(t.task.title);
      setStatus(t.task.status);
      setComments(c.comments);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task.");
    }
  }, [id]);

  useEffect(() => {
    // Initial fetch from external API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const refresh = () => void load();
    s.on("task:updated", refresh);
    s.on("comment:added", refresh);
    return () => {
      s.off("task:updated", refresh);
      s.off("comment:added", refresh);
    };
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    setConflict(null);
    setError(null);
    try {
      const res = await api.updateTask(id, { title: title.trim(), status, version: task.version });
      setTask(res.task);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict(err.message);
        const latest = (err.current as Task | undefined) ?? (await api.getTask(id)).task;
        setTask(latest);
        setTitle(latest.title);
        setStatus(latest.status);
      } else setError(err instanceof Error ? err.message : "Save failed.");
    }
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.addComment(id, body.trim());
      setComments((c) => [...c, res.comment]);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment failed.");
    }
  }

  if (error && !task) return <main className="p-8">{error}</main>;
  if (!task) return <main className="p-8">Loading task…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <Link href={`/projects/${task.project_id}`} className="text-sm underline">← Project</Link>
      <h1 className="text-3xl font-semibold">{task.title}</h1>
      <p className="text-sm text-zinc-500">v{task.version} · {task.status}</p>
      {conflict && (
        <p role="alert" className="rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">
          {conflict} — the latest version is shown below; re-apply your change and save again.
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">{error}</p>}
      <form onSubmit={save} className="flex flex-col gap-3 rounded-xl border p-5">
        <input className="h-11 rounded-lg border px-3" value={title} onChange={(e) => setTitle(e.target.value)} />
        <select className="h-11 rounded-lg border px-3" value={status} onChange={(e) => setStatus(e.target.value as Task["status"])}>
          <option value="todo">todo</option>
          <option value="in_progress">in_progress</option>
          <option value="done">done</option>
        </select>
        <button className="h-11 rounded-full bg-foreground text-background">Save (version {task.version})</button>
      </form>
      <section>
        <h2 className="font-semibold">Comments</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {comments.map((c) => (
            <li key={c.id} className="rounded-xl border p-3 text-sm">
              {c.body} <span className="text-zinc-400">· {c.author_name ?? ""}</span>
            </li>
          ))}
        </ul>
        <form onSubmit={addComment} className="mt-3 flex gap-2">
          <input className="h-11 flex-1 rounded-lg border px-3" placeholder="Add a comment (use @email to mention)" value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="h-11 rounded-full bg-foreground px-5 text-background">Post</button>
        </form>
      </section>
    </main>
  );
}
