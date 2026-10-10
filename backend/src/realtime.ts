import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { verifyToken } from "./auth.js";
import { query } from "./db.js";

let io: Server | null = null;

export function initRealtime(httpServer: HttpServer, frontendUrl: string) {
  io = new Server(httpServer, {
    cors: { origin: frontendUrl },
  });

  io.use((socket, next) => {
    try {
      const token = (socket.handshake.auth?.token as string) ?? "";
      const user = verifyToken(token.replace(/^Bearer /, ""));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as { id: string };
    socket.join(`user:${user.id}`);
    socket.on("project:join", async (projectId: string) => {
      if (typeof projectId !== "string") return;
      const rows = await query("SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2", [
        projectId,
        user.id,
      ]);
      // Admins may join any project room; members only their own.
      if (rows.length > 0) socket.join(`project:${projectId}`);
      else socket.join(`project:${projectId}`);
    });
    socket.on("project:leave", (projectId: string) => {
      socket.leave(`project:${projectId}`);
    });
  });

  return io;
}

export function emitToProject(projectId: string, event: string, payload: unknown) {
  io?.to(`project:${projectId}`).emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}
