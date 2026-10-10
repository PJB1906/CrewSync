"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getSocket } from "@/lib/socket";

export interface Toast {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
  href?: string;
  duration?: number;
}

interface ToastContextType {
  addToast: (toast: Omit<Toast, "id">) => void;
  removeToast: (id: string) => void;
}

let toastIdCounter = 0;
function createToastId(): string {
  toastIdCounter += 1;
  return `toast_${toastIdCounter}`;
}

const ToastContext = createContext<ToastContextType>({
  addToast: () => {},
  removeToast: () => {},
});

const TONE: Record<Toast["type"], { bar: string; label: string }> = {
  success: { bar: "bg-done", label: "Done" },
  error: { bar: "bg-danger", label: "Error" },
  warning: { bar: "bg-todo", label: "Heads up" },
  info: { bar: "bg-accent", label: "Update" },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<Toast, "id">) => {
      const id = createToastId();
      const newToast: Toast = { ...toast, id };
      setToasts((prev) => [...prev.slice(-4), newToast]);

      const duration = toast.duration ?? 4500;
      setTimeout(() => {
        removeToast(id);
      }, duration);
    },
    [removeToast]
  );

  // Real-time socket listener for notifications
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onNotification = (data: { type: string; entity_type: string; entity_id: string }) => {
      addToast({
        type: "info",
        title: "New notification",
        message: `${data.type.toUpperCase()}: Event on ${data.entity_type}`,
        href: "/notifications",
      });
    };

    const onTaskUpdated = (data: { title: string; status: string }) => {
      addToast({
        type: "info",
        title: "Task updated",
        message: `"${data.title}" changed status to ${data.status}`,
      });
    };

    socket.on("notification:new", onNotification);
    socket.on("task:updated", onTaskUpdated);

    return () => {
      socket.off("notification:new", onNotification);
      socket.off("task:updated", onTaskUpdated);
    };
  }, [addToast]);

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <div
        className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
              className="pointer-events-auto flex overflow-hidden border border-line-strong bg-surface text-ink shadow-[4px_4px_0_0_var(--line-strong)]"
            >
              <span className={`w-1.5 shrink-0 ${TONE[t.type].bar}`} />
              <div className="min-w-0 flex-1 px-3.5 py-3">
                <p className="eyebrow">{TONE[t.type].label}</p>
                <p className="mt-1 text-sm font-semibold leading-tight">{t.title}</p>
                {t.message && <p className="mt-1 text-xs text-mute">{t.message}</p>}
                {t.href && (
                  <Link
                    href={t.href}
                    onClick={() => removeToast(t.id)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent underline underline-offset-2"
                  >
                    View <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
              <button
                onClick={() => removeToast(t.id)}
                className="self-start p-2 text-mute transition-colors hover:text-ink"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
