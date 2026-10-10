import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { createServer } from "node:http";
import { authRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
import { usersRouter } from "./routes/users.js";
import { projectsRouter } from "./routes/projects.js";
import { tasksRouter } from "./routes/tasks.js";
import { commentsRouter } from "./routes/comments.js";
import { activityRouter, notificationsRouter } from "./routes/notifications.js";
import { initRealtime } from "./realtime.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const FRONTEND_URL = process.env.FRONTEND_URL ?? "http://localhost:3000";

app.use(helmet());
app.use(morgan("dev"));
app.use(cors({ origin: FRONTEND_URL }));
app.use(express.json({ limit: "100kb" }));

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/projects", projectsRouter);
app.use("/api", tasksRouter);
app.use("/api", commentsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api", activityRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Central error handler — never leak stack traces to clients.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

if (process.env.NODE_ENV !== "test") {
  const httpServer = createServer(app);
  initRealtime(httpServer, FRONTEND_URL);
  httpServer.listen(PORT, () => {
    console.log(`NeoStats API listening on http://localhost:${PORT}`);
  });
}

export default app;
