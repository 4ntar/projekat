import { createApp } from "./app.ts";
import { loadConfig } from "./config/env.ts";
import { createDatabase } from "./core/db/database.ts";
import { createLogger } from "./core/logging/logger.ts";
import { createMailer } from "./core/mail/mailer.ts";
import { createRateLimits } from "./core/security/rate-limit.ts";
import { systemClock } from "./core/time/clock.ts";

const config = loadConfig();
const logger = createLogger(config);
const database = createDatabase(config, logger);

const mailer = createMailer(config, logger);
const rateLimits = createRateLimits({ store: config.RATE_LIMIT_STORE, pool: database.pool, globalPerMinute: config.RATE_LIMIT_GLOBAL_PER_MINUTE });

const app = createApp({ config, logger, db: database.prisma, clock: systemClock, mailer, rateLimits });
const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, "MojGrad.ba API listening");
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close(async () => {
    await database.close();
    logger.info("bye");
    process.exit(0);
  });
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
