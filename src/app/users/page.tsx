"use client";

import { useEffect, useState } from "react";
import { api, type User } from "@/lib/api";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("team_member");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listUsers().then((r) => setUsers(r.users)).catch((e) => setError(String(e)));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createUser(email.trim(), password, name.trim(), role);
      setUsers((u) => [res.user, ...u]);
      setEmail(""); setPassword(""); setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed.");
    }
  }

  async function toggleActive(u: User) {
    try {
      const res = await api.updateUser(u.id, { is_active: !(u.is_active ?? true) } as Partial<User>);
      setUsers((list) => list.map((x) => (x.id === u.id ? res.user : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <h1 className="text-3xl font-semibold">Users (Admin)</h1>
      {error && <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">{error}</p>}
      <form onSubmit={create} className="flex flex-col gap-3 rounded-xl border p-5">
        <h2 className="font-semibold">Create user</h2>
        <input className="h-11 rounded-lg border px-3" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="h-11 rounded-lg border px-3" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="h-11 rounded-lg border px-3" type="password" placeholder="Password (8+)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <select className="h-11 rounded-lg border px-3" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="admin">admin</option>
          <option value="project_manager">project_manager</option>
          <option value="team_member">team_member</option>
          <option value="viewer">viewer</option>
        </select>
        <button className="h-11 rounded-full bg-foreground text-background">Create</button>
      </form>
      <ul className="flex flex-col gap-2 text-sm">
        {users.map((u) => (
          <li key={u.id} className="flex items-center justify-between rounded-xl border p-3">
            <span>{u.name} ({u.email}) — {u.role} {u.is_active === false ? "[deactivated]" : ""}</span>
            <button className="rounded-full border px-3 py-1" onClick={() => void toggleActive(u)}>
              {u.is_active === false ? "Activate" : "Deactivate"}
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
