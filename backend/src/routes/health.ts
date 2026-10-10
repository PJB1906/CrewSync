import { Router } from "express";
import { checkDb } from "../db.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const db = await checkDb();
  if (!db) {
    res.status(503).json({ ok: false, db: false, error: "Database unreachable" });
    return;
  }
  res.json({ ok: true, db: true });
});
