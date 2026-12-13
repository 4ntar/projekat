import { createApp } from "./app.ts";
import { loadConfig } from "./config/env.ts";
import { createDatabase } from "./core/db/database.ts";
import { createJobRunner, type JobRunner } from "./core/jobs/jobs.ts";
import { createLogger } from "./core/logging/logger.ts";
import { createMailer } from "./core/mail/mailer.ts";
import { createRateLimits, prepareRateLimitStore } from "./core/security/rate-limit.ts";
import { createStorage } from "./core/storage/storage.ts";
import { systemClock } from "./core/time/clock.ts";
import { airQualityJobs } from "./modules/air-quality/air-quality.jobs.ts";
import { createAirQualityService } from "./modules/air-quality/air-quality.service.ts";
import { createGeocoder } from "./modules/geocoding/geocoder.ts";
import { mediaJobs } from "./modules/media/media.jobs.ts";
import { pushJobs } from "./modules/push/push.jobs.ts";
import { createPushService } from "./modules/push/push.service.ts";

const config = loadConfig();
const logger = createLogger(config);
const database = createDatabase(config, logger);

const mailer = createMailer(config, logger);
// The limiters share one table, created here once (rate-limit.ts).
if (config.RATE_LIMIT_STORE === "postgres") await prepareRateLimitStore(database.pool);
const rateLimits = createRateLimits({ store: config.RATE_LIMIT_STORE, pool: database.pool, globalPerMinute: config.RATE_LIMIT_GLOBAL_PER_MINUTE, ipFactor: config.RATE_LIMIT_IP_FACTOR });
const clock = systemClock;
const db = database.prisma;
const storage = createStorage(config, db);
// One geocoder per process: its queue enforces the provider's 1 request/second for the whole app.
const geocoder = createGeocoder(config, { db, clock, logger });
// One per process: the routes and the job share its one-refresh-per-city rule.
const airQuality = createAirQualityService({ config, db, clock, logger });
// One per process: the routes, the outbox loop and the scheduled pushes share it (ADR 028).
const push = createPushService({ config, db, clock, logger });

const app = createApp({ config, logger, db, clock, mailer, rateLimits, storage, geocoder, airQuality, push });
const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV, storage: storage.driver, web: Boolean(config.WEB_DIST_DIR) }, "MojGrad.ba API listening");
  if (config.MAIL_DRIVER === "smtp" || config.MAIL_DRIVER === "brevo") {
    const target = config.MAIL_DRIVER === "smtp" ? { host: config.SMTP_HOST } : { api: config.BREVO_API_URL };
    const hint =
      config.MAIL_DRIVER === "smtp"
        ? "check SMTP_HOST, SMTP_USER and SMTP_PASSWORD"
        : "check BREVO_API_KEY and Brevo's authorised IPs (docs/OPERATIONS.md)";
    // An SMTP server on this machine is the development catcher (Mailpit): say so, since "ready" alone reads as
    // if mail reached real inboxes (owner report 2026-12-13: a verification e-mail never arrived).
    const catcher = config.MAIL_DRIVER === "smtp" && ["localhost", "127.0.0.1", "::1"].includes(config.SMTP_HOST.toLowerCase());
    void mailer.verify().then((r) =>
      !r.ok
        ? logger.warn({ integration: config.MAIL_DRIVER, ...target, reason: r.reason }, `e-mail delivery NOT ready: ${hint}`)
        : catcher
          ? logger.warn(
              { integration: config.MAIL_DRIVER, ...target, port: config.SMTP_PORT },
              "e-mail goes to Mailpit on this machine (http://localhost:8025), NOT to real inboxes: README, \"E-mail to real inboxes\"",
            )
          : logger.info({ integration: config.MAIL_DRIVER, ...target, from: config.MAIL_FROM }, "e-mail delivery ready"),
    );
  }
});

let jobs: JobRunner | null = null;
if (config.JOBS_ENABLED) {
  jobs = createJobRunner({
    connectionString: config.DATABASE_URL,
    logger,
    jobs: [...mediaJobs({ db, storage, logger, clock }), ...airQualityJobs(airQuality), ...pushJobs(push, { airQuality: airQuality.enabled })],
  });
  jobs.start().catch((err: unknown) => logger.error({ err }, "background jobs failed to start"));
  // The push outbox runs also without VAPID keys: it then only clears the flags, so they never pile up.
  push.start();
  logger.info({ push: push.enabled }, push.enabled ? "web push on" : "web push off (no VAPID keys)");
}

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close(async () => {
    await push.stop();
    await jobs?.stop().catch((err: unknown) => logger.error({ err }, "stopping background jobs failed"));
    await database.close();
    logger.info("bye");
    process.exit(0);
  });
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
