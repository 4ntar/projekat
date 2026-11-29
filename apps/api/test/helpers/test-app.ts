import { createApp } from "../../src/app.ts";
import { loadConfig } from "../../src/config/env.ts";
import { createDatabase, type Database } from "../../src/core/db/database.ts";
import { createLogger } from "../../src/core/logging/logger.ts";
import { fixedClock } from "../../src/core/time/clock.ts";

/** Builds the real Express app against the test database. Call `close()` in afterAll. */
export function createTestApp(overrides: Partial<NodeJS.ProcessEnv> = {}) {
  const config = loadConfig({ ...process.env, ...overrides });
  const logger = createLogger(config);
  const database: Database = createDatabase(config, logger);
  const clock = fixedClock("2026-11-29T12:00:00.000Z");
  const app = createApp({ config, logger, db: database.prisma, clock });
  return { app, config, db: database.prisma, clock, close: () => database.close() };
}
