// Writes apps/api/openapi.json from the route registry. CI regenerates it and fails on drift.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/config/env.ts";
import { createLogger } from "../src/core/logging/logger.ts";
import { buildOpenApiDocument } from "../src/core/openapi/document.ts";
import { createMailer } from "../src/core/mail/mailer.ts";
import { createRateLimits } from "../src/core/security/rate-limit.ts";
import { systemClock } from "../src/core/time/clock.ts";
import type { Db } from "../src/core/db/database.ts";
import { buildRoutes } from "../src/routes.ts";

const config = loadConfig({ ...process.env, LOG_LEVEL: "silent" });
const logger = createLogger(config);
// Route factories only capture dependencies; nothing touches the database here.
const routes = buildRoutes({
  config,
  logger,
  db: {} as Db,
  clock: systemClock,
  mailer: createMailer({ ...config, MAIL_DRIVER: "none" }, logger),
  rateLimits: createRateLimits({ store: "memory", globalPerMinute: 1 }),
});
const document = buildOpenApiDocument(routes, { cookieName: config.sessionCookieName });
const out = fileURLToPath(new URL("../openapi.json", import.meta.url));
writeFileSync(out, `${JSON.stringify(document, null, 2)}\n`);
console.log(`OpenAPI written to ${out} (${Object.keys(document.paths ?? {}).length} paths)`);
