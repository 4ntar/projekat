// Test-database isolation. Refuses to touch any database whose name does not end in
// "_test" or "_e2e", so a misconfigured URL can never wipe development or production data.
import pg from "pg";

export function assertDisposableDatabase(url: string): void {
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/_(test|e2e)$/.test(name)) {
    throw new Error(`Refusing to clean database "${name}": only *_test or *_e2e databases are disposable.`);
  }
}

/** Empties every application table (schema stays). Runs as the migrator role, which owns the tables. */
export async function truncateAllTables(migratorUrl: string): Promise<void> {
  assertDisposableDatabase(migratorUrl);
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
