// Runs a command against the disposable perf database (docs/PERFORMANCE.md): DATABASE_URL and
// MIGRATOR_DATABASE_URL from .env with the database swapped to mojgrad_perf_test.
// Usage (from apps/api): node scripts/perf-env.mjs <command> [args...]
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

try {
  process.loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
} catch {
  // CI: real environment variables
}
const swap = (url) => {
  const u = new URL(url);
  u.pathname = "/mojgrad_perf_test";
  return u.toString();
};
for (const key of ["DATABASE_URL", "MIGRATOR_DATABASE_URL"]) {
  if (!process.env[key]) throw new Error(`${key} is not set`);
  process.env[key] = swap(process.env[key]);
}
const [cmd, ...args] = process.argv.slice(2);
const result = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32", env: process.env });
process.exit(result.status ?? 1);
