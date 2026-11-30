// Destructive maintenance helpers, shared by the integration tests and `db:seed -- --fresh`.
// Each caller passes the database-name suffixes it may wipe; anything else is refused, so a
// misconfigured URL can never empty a production database.
import pg from "pg";

export function assertDisposableDatabase(url: string, allowedSuffixes: readonly string[]): void {
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!allowedSuffixes.some((suffix) => name.endsWith(suffix))) {
    throw new Error(`Refusing to clean database "${name}": only ${allowedSuffixes.map((s) => `*${s}`).join(", ")} databases may be wiped.`);
  }
}

/** Empties every application table (the schema stays). Must run as the owner (migrator) role. */
export async function truncateAllTables(migratorUrl: string, allowedSuffixes: readonly string[]): Promise<void> {
  assertDisposableDatabase(migratorUrl, allowedSuffixes);
  const client = new pg.Client({ connectionString: migratorUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    );
    if (rows.length === 0) return;
    const list = rows.map((r) => `"public"."${r.tablename.replaceAll('"', '""')}"`).join(", ");
    // TRUNCATE does not fire the row-level append-only triggers.
    await client.query(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  } finally {
    await client.end();
  }
}
