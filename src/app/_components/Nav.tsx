"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearSession, getSessionUser } from "@/lib/api";
import { disconnectSocket } from "@/lib/socket";
import { useEffect, useState } from "react";

export function Nav() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    // Read session once on mount for nav display.
    const u = getSessionUser();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail(u?.email ?? null);
    setRole(u?.role ?? null);
  }, []);

  if (!email) return null;
  return (
    <header className="flex items-center gap-4 border-b px-6 py-3 text-sm">
      <Link href="/dashboard" className="font-semibold">NeoStats</Link>
      <Link href="/projects">Projects</Link>
      <Link href="/notifications">Notifications</Link>
      {role === "admin" && <Link href="/users">Users</Link>}
      <Link href="/profile">Profile</Link>
      <span className="ml-auto text-zinc-500">{email} ({role})</span>
      <button
        className="rounded-full border px-3 py-1"
        onClick={() => {
          clearSession();
          disconnectSocket();
          router.push("/login");
        }}
      >
        Sign out
      </button>
    </header>
  );
}
