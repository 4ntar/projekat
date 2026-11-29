// Prisma 7 CLI configuration. Prisma 7 does not load .env files itself.
// The CLI connects as the *migrator* role (DDL). The API runtime uses DATABASE_URL (app role).
import { fileURLToPath } from "node:url";
import { defineConfig, env } from "prisma/config";

try {
  process.loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch {
  // No .env file (CI / production): rely on the real environment.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed/index.ts",
  },
  datasource: {
    url: env("MIGRATOR_DATABASE_URL"),
  },
});
