"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

export function ApiStatus() {
  const [state, setState] = useState<"loading" | "ok" | "down">("loading");

  useEffect(() => {
    api
      .health()
      .then((h) => setState(h.ok && h.db ? "ok" : "down"))
      .catch(() => setState("down"));
  }, []);

  if (state === "loading") {
    return (
      <div className="flex items-center gap-2 p-3  border border-line bg-surface text-xs text-mute">
        <Loader2 className="w-4 h-4 animate-spin text-accent" />
        <span>Verifying API and PostgreSQL connectivity…</span>
      </div>
    );
  }

  if (state === "ok") {
    return (
      <div className="flex items-center gap-2 p-3  border border-done/30 bg-done/10 text-xs text-done">
        <CheckCircle2 className="w-4 h-4 text-done shrink-0" />
        <span>API server and PostgreSQL database are online and healthy.</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 p-3  border border-danger/30 bg-danger/10 text-xs text-danger">
      <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
      <span>API or database is unreachable. Verify Docker container and backend process.</span>
    </div>
  );
}
