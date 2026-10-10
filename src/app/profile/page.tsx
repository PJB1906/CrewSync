"use client";

import { getSessionUser } from "@/lib/api";

export default function ProfilePage() {
  const user = typeof window !== "undefined" ? getSessionUser() : null;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-8 py-12">
      <h1 className="text-3xl font-semibold">Profile</h1>
      {user ? (
        <div className="rounded-xl border p-5 text-sm leading-8">
          <p><span className="text-zinc-500">Name:</span> {user.name}</p>
          <p><span className="text-zinc-500">Email:</span> {user.email}</p>
          <p><span className="text-zinc-500">Role:</span> {user.role}</p>
        </div>
      ) : (
        <p className="text-sm text-zinc-500">Not signed in.</p>
      )}
    </main>
  );
}
