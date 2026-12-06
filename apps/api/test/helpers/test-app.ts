import { createApp, type AppDeps } from "../../src/app.ts";
import { loadConfig } from "../../src/config/env.ts";
import { createDatabase, type Database } from "../../src/core/db/database.ts";
import { createLogger } from "../../src/core/logging/logger.ts";
import { createMailer } from "../../src/core/mail/mailer.ts";
import { createRateLimits } from "../../src/core/security/rate-limit.ts";
import { fixedClock } from "../../src/core/time/clock.ts";

/**
 * Builds the real Express app against the test database. Call `close()` in afterAll.
 * `inject` replaces infrastructure (media storage, geocoder); tests never reach real providers.
 */
export function createTestApp(overrides: Partial<NodeJS.ProcessEnv> = {}, inject: Pick<AppDeps, "storage" | "geocoder"> = {}) {
  const config = loadConfig({ ...process.env, ...overrides });
  const logger = createLogger(config);
  const database: Database = createDatabase(config, logger);
  const clock = fixedClock("2026-11-29T12:00:00.000Z");
  const mailer = createMailer(config, logger);
  const rateLimits = createRateLimits({ store: "memory", globalPerMinute: config.RATE_LIMIT_GLOBAL_PER_MINUTE, ipFactor: config.RATE_LIMIT_IP_FACTOR });
  const app = createApp({ config, logger, db: database.prisma, clock, mailer, rateLimits, ...inject });
  return { app, config, logger, db: database.prisma, clock, mailer, rateLimits, close: () => database.close() };
}
