import { Router } from "express";
import type { Db } from "../../core/db/database.ts";

/** Liveness and readiness probes (docs/ARCHITECTURE.md §13). Not part of /api/v1. */
export function healthRouter(db: Db): Router {
  const router = Router();
  const startedAt = Date.now();

  router.get("/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "ok", uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) });
  });

  router.get("/health/ready", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      await Promise.race([
        db.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error("db timeout")), 2_000)),
      ]);
      res.json({ status: "ready", checks: { database: "ok" } });
    } catch {
      res.status(503).json({ status: "unavailable", checks: { database: "unreachable" } });
    }
  });

  return router;
}
