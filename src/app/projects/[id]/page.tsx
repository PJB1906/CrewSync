"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, api, type ActivityEntry, type Member, type Project, type Task } from "@/lib/api";
import { getSocket } from "@/lib/socket";

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [tab, setTab] = useState<"tasks" | "team" | "activity">("tasks");
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, t, m, a] = await Promise.all([
        api.getProject(id),
        api.listTasks(id),
        api.listMembers(id),
        api.getActivity(id),
      ]);
      setProject(p.project);
      setTasks(t.tasks);
      setMembers(m.members);
      setActivity(a.activity);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project.");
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
    s.emit("project:join", id);
    const refresh = () => void load();
    s.on("task:created", refresh);
    s.on("task:updated", refresh);
    s.on("task:deleted", refresh);
    s.on("comment:added", refresh);
    s.on("activity:new", refresh);
    s.on("member:changed", refresh);
    return () => {
      s.emit("project:leave", id);
      s.off("task:created", refresh);
      s.off("task:updated", refresh);
      s.off("task:deleted", refresh);
      s.off("comment:added", refresh);
      s.off("activity:new", refresh);
      s.off("member:changed", refresh);
    };
  }, [id, load]);

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createTask(id, { title: title.trim() });
      setTasks((t) => [res.task, ...t]);
      setTitle("");
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message} (${err.status})` : "Create failed.");
    }
  }

  if (error && !project) return <main className="p-8">{error}</main>;
  if (!project) return <main className="p-8">Loading project…</main>;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <div>
        <Link href="/projects" className="text-sm underline">← Projects</Link>
        <h1 className="mt-2 text-3xl font-semibold">{project.name}</h1>
        <p className="text-sm text-zinc-500">{project.description} · {project.status}</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">{error}</p>}
      <div className="flex gap-2 text-sm">
        {(["tasks", "team", "activity"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full border px-4 py-2 ${tab === t ? "bg-foreground text-background" : ""}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "tasks" && (
        <>
          <form onSubmit={createTask} className="flex gap-2">
            <input className="h-11 flex-1 rounded-lg border px-3" placeholder="New task title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="h-11 rounded-full bg-foreground px-5 text-background">Add</button>
          </form>
          <ul className="flex flex-col gap-3">
            {tasks.map((t) => (
              <li key={t.id} className="rounded-xl border p-4">
                <Link href={`/tasks/${t.id}`} className="font-medium underline">{t.title}</Link>
                <p className="text-sm text-zinc-500">{t.status} · v{t.version}</p>
              </li>
            ))}
            {tasks.length === 0 && <li className="text-sm text-zinc-500">No tasks yet.</li>}
          </ul>
        </>
      )}

      {tab === "team" && (
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li key={m.id} className="rounded-xl border p-3 text-sm">
              {m.name} ({m.email}) — {m.project_role}
            </li>
          ))}
        </ul>
      )}

      {tab === "activity" && (
        <ul className="flex flex-col gap-2 text-sm">
          {activity.map((a) => (
            <li key={a.id} className="rounded-xl border p-3">
              <span className="font-medium">{a.action}</span> · {a.entity_type}:{a.entity_id} ·{" "}
              <span className="text-zinc-500">{new Date(a.created_at).toLocaleString()}</span>
            </li>
          ))}
          {activity.length === 0 && <li className="text-zinc-500">No activity yet.</li>}
        </ul>
      )}
    </main>
  );
}
