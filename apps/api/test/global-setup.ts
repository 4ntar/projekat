// Prepares the dedicated test database once per integration run:
// 1) apply pending migrations (non-destructive `prisma migrate deploy`),
// 2) empty all application tables (guarded: only *_test / *_e2e databases).
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { applyTestEnv } from "./env.ts";
import { assertDisposableDatabase, truncateAllTables } from "./helpers/db-reset.ts";

export default async function setup(): Promise<void> {
  applyTestEnv();
  const migratorUrl = process.env.MIGRATOR_DATABASE_URL!;
  assertDisposableDatabase(migratorUrl);

  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    stdio: "pipe",
  });
  await truncateAllTables(migratorUrl);
}
