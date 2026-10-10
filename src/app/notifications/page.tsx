"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Notification } from "@/lib/api";
import { getSocket } from "@/lib/socket";

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    const r = await api.listNotifications();
    setItems(r.notifications);
    setUnread(r.unread);
  }, []);

  useEffect(() => {
    // Initial fetch from external API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const refresh = () => void load();
    s.on("notification:new", refresh);
    return () => {
      s.off("notification:new", refresh);
    };
  }, [load]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold">Notifications ({unread} unread)</h1>
        <button
          className="rounded-full border px-4 py-2 text-sm"
          onClick={() => api.markAllRead().then(() => void load())}
        >
          Mark all read
        </button>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {items.map((n) => (
          <li key={n.id} className={`rounded-xl border p-3 ${n.is_read ? "opacity-60" : "font-medium"}`}>
            {n.type} · {n.entity_type}:{n.entity_id} · {new Date(n.created_at).toLocaleString()}
            {!n.is_read && (
              <button className="ml-3 underline" onClick={() => api.markRead(n.id).then(() => void load())}>
                mark read
              </button>
            )}
          </li>
        ))}
        {items.length === 0 && <li className="text-zinc-500">No notifications.</li>}
      </ul>
    </main>
  );
}
