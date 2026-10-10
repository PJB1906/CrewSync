"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, getSessionUser, type Project } from "@/lib/api";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const user = typeof window !== "undefined" ? getSessionUser() : null;
  const canCreate = user?.role === "admin" || user?.role === "project_manager";

  useEffect(() => {
    api.listProjects().then((r) => setProjects(r.projects)).catch((e) => setError(String(e)));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createProject(name.trim(), description);
      setProjects((p) => [res.project, ...p]);
      setName("");
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <h1 className="text-3xl font-semibold">Projects</h1>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">{error}</p>}
      {canCreate && (
        <form onSubmit={create} className="flex flex-col gap-3 rounded-xl border p-5">
          <h2 className="font-semibold">New project</h2>
          <input className="h-11 rounded-lg border px-3" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className="rounded-lg border p-3" rows={2} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <button className="h-11 rounded-full bg-foreground text-background">Create</button>
        </form>
      )}
      <ul className="flex flex-col gap-3">
        {projects.map((p) => (
          <li key={p.id} className="rounded-xl border p-4">
            <Link href={`/projects/${p.id}`} className="font-medium underline">{p.name}</Link>
            <p className="text-sm text-zinc-500">{p.description} · {p.status}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
