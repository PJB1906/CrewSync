"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api, getSessionUser, type Project } from "@/lib/api";
import { getSocket } from "@/lib/socket";

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [unread, setUnread] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "unauthorized" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    if (typeof window !== "undefined" && !localStorage.getItem("neostats_token")) {
      setStatus("unauthorized");
      return;
    }
    try {
      const [p, n] = await Promise.all([api.listProjects(), api.listNotifications()]);
      setProjects(p.projects);
      setUnread(n.unread);
      setStatus("ready");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setStatus("unauthorized");
      else {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Failed to load.");
      }
    }
  }, []);

  useEffect(() => {
    // Initial fetch from external API on mount; state updates happen in the async fetch callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const refresh = () => void load();
    s.on("task:created", refresh);
    s.on("task:updated", refresh);
    s.on("task:deleted", refresh);
    s.on("notification:new", refresh);
    return () => {
      s.off("task:created", refresh);
      s.off("task:updated", refresh);
      s.off("task:deleted", refresh);
      s.off("notification:new", refresh);
    };
  }, [load]);

  if (status === "loading") return <main className="p-8">Loading dashboard…</main>;
  if (status === "unauthorized")
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 p-8">
        <h1 className="text-2xl font-semibold">Sign-in required</h1>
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
      <div>
        <h1 className="text-3xl font-semibold">Dashboard</h1>
        <p className="text-sm text-zinc-500">
          {user ? `${user.name} (${user.email}, ${user.role})` : ""} ·{" "}
          <Link className="underline" href="/notifications">
            {unread} unread notifications
          </Link>
        </p>
      </div>
      {message && (
        <p role="alert" className="rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">
          {message} <button className="underline" onClick={() => void load()}>Retry</button>
        </p>
      )}
      <div className="flex gap-3 text-sm">
        <Link className="rounded-full border px-4 py-2" href="/projects">All projects</Link>
        {user?.role === "admin" && <Link className="rounded-full border px-4 py-2" href="/users">Manage users</Link>}
      </div>
      <ul className="flex flex-col gap-3">
        {projects.map((p) => (
          <li key={p.id} className="rounded-xl border p-4">
            <Link href={`/projects/${p.id}`} className="font-medium underline">
              {p.name}
            </Link>
            <p className="text-sm text-zinc-500">{p.description} · {p.status}</p>
          </li>
        ))}
        {projects.length === 0 && status === "ready" && (
          <li className="text-sm text-zinc-500">No projects yet.</li>
        )}
      </ul>
    </main>
  );
}
