import { Server } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { loadActiveUser, verifyToken } from "./auth.js";
import { canReadProject, getProjectRole } from "./permissions.js";

let io: Server | null = null;

export function initRealtime(httpServer: HttpServer, frontendUrl: string) {
  io = new Server(httpServer, {
    cors: { origin: frontendUrl },
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth?.token as string) ?? "";
      const claims = verifyToken(token.replace(/^Bearer /, ""));
      const user = await loadActiveUser(claims.id);
      if (!user) throw new Error("inactive");
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as { id: string };
    socket.join(`user:${user.id}`);
    socket.on("project:join", async (projectId: unknown) => {
      if (typeof projectId !== "string") return;
      try {
        // Check the database on every join: role and membership can change.
        const current = await loadActiveUser(user.id);
        if (!current) return;
        const projectRole = await getProjectRole(projectId, current.id);
        if (canReadProject(current.role, projectRole)) socket.join(`project:${projectId}`);
      } catch {
        // Malformed ids and database errors leave the socket outside the room.
      }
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

/** Stop live updates for someone removed from a project (admins keep access). */
export async function removeFromProjectRoom(projectId: string, userId: string) {
  const user = await loadActiveUser(userId);
  if (user?.role === "admin") return;
  io?.in(`user:${userId}`).socketsLeave(`project:${projectId}`);
}

/** Drop every live connection for a user whose access changed. */
export function disconnectUser(userId: string) {
  io?.in(`user:${userId}`).disconnectSockets(true);
}
