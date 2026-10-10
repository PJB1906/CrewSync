"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { api, type Notification } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useToast } from "../_components/ToastContext";
import {
  Bell,
  CheckCheck,
  Check,
  ExternalLink,
  AtSign,
  UserCheck,
  MessageSquare,
  Users,
  Activity,
} from "lucide-react";

export default function NotificationsPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.listNotifications();
      setItems(res.notifications);
      setUnreadCount(res.unread);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  // Real-time synchronization
  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    const onNew = () => void loadNotifications();
    s.on("notification:new", onNew);

    return () => {
      s.off("notification:new", onNew);
    };
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.markRead(id);
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      addToast({
        type: "success",
        title: "All Caught Up",
        message: "All notifications marked as read.",
      });
    } catch {
      // ignore
    }
  };

  const filteredItems = useMemo(() => {
    if (filter === "unread") return items.filter((n) => !n.is_read);
    return items;
  }, [items, filter]);

  const getIconForType = (type: string) => {
    switch (type) {
      case "assignment":
        return <UserCheck className="w-4 h-4 text-mute" />;
      case "status":
        return <Activity className="w-4 h-4 text-done" />;
      case "mention":
        return <AtSign className="w-4 h-4 text-accent" />;
      case "membership":
        return <Users className="w-4 h-4 text-mute" />;
      case "comment":
      default:
        return <MessageSquare className="w-4 h-4 text-todo" />;
    }
  };

  const getTargetUrl = (n: Notification) => {
    if (n.entity_type === "task") return `/tasks/${n.entity_id}`;
    if (n.project_id) return `/projects/${n.project_id}`;
    return "#";
  };

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="text-5xl sm:text-6xl">
          Notifications
          </h1>
          <p className="text-sm text-mute mt-1">
            Real-time feed for assignments, mentions, status shifts, and project changes.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2  border border-line bg-ink/5 hover:bg-ink/10 text-ink text-xs font-semibold transition-all"
          >
            <CheckCheck className="w-4 h-4 text-accent" /> Mark all as read
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between">
        <div className="flex items-center  bg-ink/5 p-1 border border-line">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5  text-xs font-semibold transition-all ${
 filter === "all"
 ? "bg-accent text-accent-fg "
 : "text-mute hover:text-ink"
 }`}
          >
            All Activity ({items.length})
          </button>
          <button
            onClick={() => setFilter("unread")}
            className={`px-3 py-1.5  text-xs font-semibold transition-all ${
 filter === "unread"
 ? "bg-accent text-accent-fg "
 : "text-mute hover:text-ink"
 }`}
          >
            Unread Only ({unreadCount})
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div className="flex flex-col gap-3">
        {filteredItems.map((n) => {
          const targetUrl = getTargetUrl(n);

          return (
            <div
              key={n.id}
              className={`p-4  border transition-all flex items-start justify-between gap-4 ${
 n.is_read
 ? "border-line bg-surface text-mute"
 : "border-accent/30 bg-surface text-ink "
 }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-8 h-8  bg-ink/5 border border-line flex items-center justify-center shrink-0 mt-0.5">
                  {getIconForType(n.type)}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs uppercase tracking-wider text-accent">
                      {n.type}
                    </span>
                    <span className="text-[11px] text-faint">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-xs text-ink mt-1">
                    Event triggered on{" "}
                    <span className="font-semibold text-ink">{n.entity_type}</span>:{" "}
                    <span className="font-mono text-mute">{n.entity_id}</span>
                  </p>

                  <div className="flex items-center gap-3 mt-2.5">
                    <Link
                      href={targetUrl}
                      onClick={() => !n.is_read && handleMarkRead(n.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent hover:underline"
                    >
                      <span>Jump to {n.entity_type}</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </div>

              {!n.is_read && (
                <button
                  onClick={() => handleMarkRead(n.id)}
                  title="Mark as read"
                  className="p-1.5  text-mute hover:text-ink hover:bg-ink/10 transition-colors shrink-0"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}

        {filteredItems.length === 0 && !loading && (
          <div className="py-16 text-center  border border-dashed border-line bg-surface">
            <Bell className="w-10 h-10 text-faint mx-auto mb-3" />
            <h3 className="text-base font-semibold text-ink">
              {filter === "unread" ? "No unread notifications" : "No notifications yet"}
            </h3>
            <p className="text-xs text-faint mt-1 max-w-sm mx-auto">
              When tasks are assigned, comments are posted, or updates occur, you will be notified
              here in real time.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
