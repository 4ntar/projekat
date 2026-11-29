import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import type { AppConfig } from "../../config/env.ts";
import { PrismaClient } from "../../generated/prisma/client.ts";
import type { Logger } from "../logging/logger.ts";

export type Db = PrismaClient;
/** Either the root client or an interactive-transaction client. Repositories accept both. */
export type DbClient = Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

export interface Database {
  prisma: PrismaClient;
  pool: pg.Pool;
  close(): Promise<void>;
}

export function createDatabase(
  config: Pick<AppConfig, "DATABASE_URL" | "DATABASE_POOL_MAX">,
  logger: Logger,
): Database {
  // Prisma 7 inherits pg's pool defaults (no connect timeout), so set them explicitly.
  const pool = new pg.Pool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });
  pool.on("error", (err) => logger.error({ err }, "postgres pool error"));
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  return {
    prisma,
    pool,
    async close() {
      await prisma.$disconnect();
      await pool.end().catch(() => undefined);
    },
  };
}
