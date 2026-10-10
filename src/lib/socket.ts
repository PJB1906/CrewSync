"use client";

import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL, getTokenRaw } from "./api";

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  if (typeof window === "undefined") return null;
  const token = getTokenRaw();
  if (!token) return null;
  if (!socket) {
    socket = io(API_URL, { auth: { token: `Bearer ${token}` } });
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

/** Subscribe to socket events; re-subscribes on mount. */
export function useSocketEvents(
  handler: (socket: Socket) => void,
  deps: unknown[] = []
) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    handler(s);
    // Socket subscription established on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ready;
}
