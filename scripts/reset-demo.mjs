// Rebuilds the hosted demo's data (docs/PRESENTATION.md §2): empties every table, then seeds again
// with report dates relative to now. Runs on your laptop against the demo database; Render is not
// involved, and the running app picks the new data up at once (sessions end: sign in again).
//
//   PowerShell:  $env:DEMO_DATABASE_URL = "<Neon owner URL>"; $env:SEED_DEMO_PASSWORD = "<demo password>"; npm run demo:reset
//
// DEMO_DATABASE_URL is deliberately not MIGRATOR_DATABASE_URL: the local .env sets that one, and a
// forgotten variable must never reset the wrong database. Only a database named *_demo is accepted.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const url = process.env.DEMO_DATABASE_URL;
if (!url) fail("Set DEMO_DATABASE_URL to the demo database's owner connection string (Neon, connection pooling off).");
let database;
try {
  database = new URL(url).pathname.slice(1);
} catch {
  fail("DEMO_DATABASE_URL is not a connection string (postgresql://user:password@host/database?sslmode=require).");
}
if (!database.endsWith("_demo")) fail(`Refusing to reset "${database}": only a database named *_demo is reset.`);
if (!process.env.SEED_DEMO_PASSWORD) fail("Set SEED_DEMO_PASSWORD: the demo accounts' password on the hosted demo (at least 12 characters).");

const apiDir = fileURLToPath(new URL("../apps/api/", import.meta.url));
const result = spawnSync(process.execPath, ["--import", "tsx", "prisma/seed/index.ts", "--fresh", "--allow-production-seed"], {
  cwd: apiDir,
  stdio: "inherit",
  env: { ...process.env, MIGRATOR_DATABASE_URL: url },
});
process.exit(result.status ?? 1);
