"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api, clearSession, getSessionUser, type Note } from "@/lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "unauthorized" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    if (typeof window !== "undefined" && !getSessionUser() && !localStorage.getItem("neostats_token")) {
      setStatus("unauthorized");
      return;
    }
    try {
      const res = await api.listNotes();
      setNotes(res.notes);
      setStatus("ready");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setStatus("unauthorized");
      else {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Failed to load notes.");
      }
    }
  }, []);

  useEffect(() => {
    // Initial fetch from external API on mount; state updates happen in the async fetch callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (title.trim().length === 0 || title.length > 120)
      return setMessage("Title is required (1–120 characters).");
    if (content.length > 5000) return setMessage("Content must be under 5000 characters.");
    try {
      const res = await api.createNote(title.trim(), content);
      setNotes((n) => [res.note, ...n]);
      setTitle("");
      setContent("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Create failed.");
    }
  }

  async function remove(id: string) {
    setMessage(null);
    try {
      await api.deleteNote(id);
      setNotes((n) => n.filter((x) => x.id !== id));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  if (status === "loading") return <main className="p-8">Loading notes…</main>;
  if (status === "unauthorized")
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 p-8">
        <h1 className="text-2xl font-semibold">Sign-in required</h1>
        <p className="text-sm text-zinc-500">Your session is missing or expired.</p>
        <button
          className="h-11 rounded-full bg-foreground text-background"
          onClick={() => router.push("/login")}
        >
          Go to sign in
        </button>
      </main>
    );

  const user = getSessionUser();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <p className="text-sm text-zinc-500">
            {user ? `${user.name} (${user.email}, ${user.role})` : ""}
          </p>
        </div>
        <button
          className="rounded-full border px-4 py-2 text-sm"
          onClick={() => {
            clearSession();
            router.push("/login");
          }}
        >
          Sign out
        </button>
      </div>

      <form onSubmit={create} className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-semibold">New note</h2>
        <input
          className="h-11 rounded-lg border px-3"
          placeholder="Title (1–120 chars)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="rounded-lg border p-3"
          rows={3}
          placeholder="Content (optional, max 5000 chars)"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button type="submit" className="h-11 rounded-full bg-foreground text-background">
          Add note
        </button>
      </form>

      {message && (
        <p role="alert" className="rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">
          {message}
        </p>
      )}
      {status === "error" && (
        <button className="underline text-sm" onClick={load}>
          Retry loading
        </button>
      )}

      <ul className="flex flex-col gap-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded-xl border p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-medium">{n.title}</p>
                {n.content && <p className="mt-1 text-sm text-zinc-600">{n.content}</p>}
                <p className="mt-2 text-xs text-zinc-400">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              <button
                className="rounded-full border px-3 py-1 text-sm"
                onClick={() => remove(n.id)}
                aria-label={`Delete ${n.title}`}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
        {notes.length === 0 && status === "ready" && (
          <li className="text-sm text-zinc-500">No notes yet — create the first one above.</li>
        )}
      </ul>
    </main>
  );
}
