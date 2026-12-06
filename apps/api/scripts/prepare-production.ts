// Runs before the API in the Docker image (docker/start.sh, docs/OPERATIONS.md §2), as the database
// owner (MIGRATOR_DATABASE_URL):
//   1. provisions the least-privilege runtime role on a managed database (e.g. Neon) the way
//      docker/postgres/init does locally, when MOJGRAD_APP_PASSWORD is set;
//   2. applies pending migrations (prisma migrate deploy), unless MIGRATE_ON_START=false;
//   3. loads the demo data into an empty database when SEED_DEMO_IF_EMPTY=true.
// It prints the runtime role's connection string on stdout and nothing else: start.sh captures it,
// so it never reaches the logs. Progress goes to stderr. Safe to repeat on every start.
// Steps 2 and 3 start a child process only when there is work: on a 0.1 CPU instance the Prisma CLI
// and the seed take minutes to load, and every wake-up from sleep runs this script again.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrationsUpToDate, type MigrationRow } from "../src/core/db/migration-status.ts";
import { APP_ROLE, runtimeDatabaseUrl } from "../src/core/db/runtime-role.ts";

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const log = (message: string) => console.error(`[prepare] ${message}`);

async function canConnect(url: string): Promise<boolean> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function provision(ownerUrl: string, appUrl: string, password: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    const { rows } = await client.query<{ db: string; owner: string }>("SELECT current_database() AS db, current_user AS owner");
    const db = client.escapeIdentifier(rows[0]!.db);
    const role = client.escapeIdentifier(APP_ROLE);

    // The role and its password: only sent when the runtime role cannot sign in yet.
    if (!(await canConnect(appUrl))) {
      await client.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN CREATE ROLE ${role} LOGIN; END IF; END $$`);
      await client.query(`ALTER ROLE ${role} WITH LOGIN PASSWORD ${client.escapeLiteral(password)}`);
      log(`runtime role ${APP_ROLE} created or its password updated`);
    }

    await client.query(`GRANT CONNECT, TEMPORARY ON DATABASE ${db} TO ${role}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    // Tables that migrations create later get data rights automatically; restrictions live in the migrations.
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`);
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${role}`);
    await client.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO ${role}`);
    // Library-managed schemas (pg-boss, rate limits): the runtime role creates its own tables there.
    for (const schema of ["pgboss", "ratelimit"]) {
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${client.escapeIdentifier(schema)}`);
      await client.query(`GRANT USAGE, CREATE ON SCHEMA ${client.escapeIdentifier(schema)} TO ${role}`);
    }
    await client.query(`ALTER ROLE ${role} IN DATABASE ${db} SET statement_timeout = '15s'`);
    await client.query(`ALTER ROLE ${role} IN DATABASE ${db} SET idle_in_transaction_session_timeout = '10s'`);

    // Repair: if migrations ran before the role existed, their grant blocks were skipped. Apply the same
    // grants as the init migration (data rights, then the append-only and no-delete restrictions).
    const missing = await client.query<{ repair: boolean }>(
      `SELECT CASE WHEN to_regclass('public.users') IS NULL THEN false ELSE NOT has_table_privilege($1, 'public.users', 'SELECT') END AS repair`,
      [APP_ROLE],
    );
    if (missing.rows[0]?.repair) {
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`);
      await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
      await client.query(`REVOKE UPDATE, DELETE ON "audit_logs", "report_status_history" FROM ${role}`);
      await client.query(`REVOKE DELETE ON "reports", "users" FROM ${role}`);
      await client.query(`REVOKE INSERT, UPDATE, DELETE ON "_prisma_migrations" FROM ${role}`);
      log("table grants for the runtime role repaired");
    }
    log(`database ${rows[0]!.db} prepared for ${APP_ROLE} (owner ${rows[0]!.owner})`);
  } finally {
    await client.end();
  }
}

async function withClient<T>(url: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** This build's migrations: the folders with a migration.sql, as the Prisma CLI reads them. */
function localMigrations(): string[] {
  const dir = path.join(apiDir, "prisma", "migrations");
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(dir, entry.name, "migration.sql")))
    .map((entry) => entry.name);
}

/** The applied migrations, or null on a database that has never been migrated. */
async function appliedMigrations(ownerUrl: string): Promise<MigrationRow[] | null> {
  return withClient(ownerUrl, async (client) => {
    const table = await client.query<{ found: boolean }>("SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS found");
    if (!table.rows[0]?.found) return null;
    const { rows } = await client.query<MigrationRow>("SELECT migration_name, finished_at, rolled_back_at FROM public._prisma_migrations");
    return rows;
  });
}

/** The seed's own --if-empty rule (prisma/seed/index.ts): a database with cities has data. */
async function demoDataPresent(ownerUrl: string): Promise<{ db: string; present: boolean }> {
  return withClient(ownerUrl, async (client) => {
    const { rows } = await client.query<{ db: string; found: boolean }>(
      "SELECT current_database() AS db, to_regclass('public.cities') IS NOT NULL AS found",
    );
    const db = rows[0]!.db;
    if (!rows[0]!.found) return { db, present: false };
    const data = await client.query<{ present: boolean }>("SELECT EXISTS (SELECT 1 FROM public.cities) AS present");
    return { db, present: Boolean(data.rows[0]?.present) };
  });
}

/** Runs a child process with its stdout sent to stderr, so only the connection string reaches stdout. */
function run(label: string, args: string[]): void {
  const result = spawnSync(process.execPath, args, { cwd: apiDir, stdio: ["ignore", 2, 2], env: process.env });
  if (result.status !== 0) throw new Error(`${label} failed (exit ${result.status ?? result.signal})`);
}

async function main(): Promise<void> {
  const ownerUrl = process.env.MIGRATOR_DATABASE_URL;
  const appPassword = process.env.MOJGRAD_APP_PASSWORD;
  if (!ownerUrl) {
    // Nothing to prepare here (migrations run elsewhere): the API uses DATABASE_URL as given.
    if (!process.env.DATABASE_URL) throw new Error("Set MIGRATOR_DATABASE_URL (database owner) or DATABASE_URL.");
    log("MIGRATOR_DATABASE_URL is not set: no provisioning, migrations or seed");
    process.stdout.write(process.env.DATABASE_URL);
    return;
  }
  let appUrl = process.env.DATABASE_URL;
  if (appPassword) {
    appUrl = runtimeDatabaseUrl(ownerUrl, appPassword);
    await provision(ownerUrl, appUrl, appPassword);
  }
  if (!appUrl) throw new Error("Set MOJGRAD_APP_PASSWORD (the runtime role is provisioned) or DATABASE_URL.");

  if (process.env.MIGRATE_ON_START !== "false") {
    const local = localMigrations();
    const applied = await appliedMigrations(ownerUrl);
    if (applied && migrationsUpToDate(applied, local)) {
      log(`all ${local.length} migrations already applied; skipped prisma migrate deploy`);
    } else {
      const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
      run("prisma migrate deploy", [prismaCli, "migrate", "deploy"]);
    }
  }
  if (process.env.SEED_DEMO_IF_EMPTY === "true") {
    const { db, present } = await demoDataPresent(ownerUrl);
    if (present) {
      log(`${db} already has data; skipped the demo seed (--if-empty)`);
    } else {
      run("demo seed", [path.join(apiDir, "dist", "seed.mjs"), "--if-empty", "--allow-production-seed"]);
    }
  }
  process.stdout.write(appUrl);
}

await main().catch((err: unknown) => {
  log(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
