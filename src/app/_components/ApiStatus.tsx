"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function ApiStatus() {
  const [state, setState] = useState<"loading" | "ok" | "down">("loading");

  useEffect(() => {
    api
      .health()
      .then((h) => setState(h.ok && h.db ? "ok" : "down"))
      .catch(() => setState("down"));
  }, []);

  if (state === "loading")
    return <p className="text-sm text-zinc-500">Checking API + database…</p>;
  if (state === "ok")
    return (
      <p className="rounded-lg bg-green-100 px-4 py-3 text-sm text-green-900">
        API and PostgreSQL are reachable.
      </p>
    );
  return (
    <p className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">
      API or database is unreachable. Start Postgres, then the backend (see README).
    </p>
  );
}
