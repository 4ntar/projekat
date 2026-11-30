// Prepares mojgrad_e2e before the run: apply migrations, then rebuild the demo seed from scratch.
// Guarded: refuses any database whose name does not end with _e2e.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { assertE2eDatabase, E2E_DATABASE_URL, E2E_MIGRATOR_DATABASE_URL } from "./support/env.ts";

export default function globalSetup(): void {
  assertE2eDatabase(E2E_DATABASE_URL);
  assertE2eDatabase(E2E_MIGRATOR_DATABASE_URL);
  const apiDir = fileURLToPath(new URL("../apps/api/", import.meta.url));
  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL, MIGRATOR_DATABASE_URL: E2E_MIGRATOR_DATABASE_URL, PRISMA_HIDE_UPDATE_MESSAGE: "1" };
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], { cwd: apiDir, env, stdio: "pipe" });
  execFileSync(process.execPath, [prismaCli, "db", "seed", "--", "--fresh"], { cwd: apiDir, env, stdio: "pipe" });
}
