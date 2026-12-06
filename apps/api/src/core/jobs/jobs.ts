// Background jobs on pg-boss (docs/ARCHITECTURE.md §7.4). pg-boss lives in schema "pgboss", outside
// Prisma's "public" schema. The runtime role (mojgrad_app) may not create schemas in the database,
// so the database setup provisions it (locally docker/postgres/init, where mojgrad_app owns it; on a
// managed host scripts/prepare-production.ts, which grants USAGE and CREATE on it) and pg-boss is
// told not to create it (`createSchema: false`).
import { PgBoss } from "pg-boss";
import type { Logger } from "../logging/logger.ts";

export const JOBS_SCHEMA = "pgboss";

export interface ScheduledJob {
  /** Queue name (kebab-case). */
  name: string;
  /** Cron expression, evaluated in UTC. */
  cron: string;
  run(): Promise<unknown>;
}

export interface JobRunner {
  start(): Promise<void>;
  stop(): Promise<void>;
}

export function createJobRunner(options: { connectionString: string; logger: Logger; jobs: readonly ScheduledJob[]; poolSize?: number }): JobRunner {
  const { logger, jobs } = options;
  const boss = new PgBoss({
    connectionString: options.connectionString,
    schema: JOBS_SCHEMA,
    createSchema: false,
    max: options.poolSize ?? 3,
    application_name: "mojgrad-jobs",
  });
  boss.on("error", (err) => logger.error({ err }, "job queue error"));

  return {
    async start() {
      await boss.start();
      for (const job of jobs) {
        await boss.createQueue(job.name);
        await boss.work(job.name, async () => {
          const started = Date.now();
          const result = await job.run();
          logger.info({ job: job.name, ms: Date.now() - started, result }, "job finished");
          return result;
        });
        await boss.schedule(job.name, job.cron, null, { tz: "UTC" });
      }
      logger.info({ jobs: jobs.map((j) => `${j.name} (${j.cron})`) }, "background jobs scheduled");
    },
    async stop() {
      await boss.stop({ graceful: true, timeout: 10_000 });
    },
  };
}
