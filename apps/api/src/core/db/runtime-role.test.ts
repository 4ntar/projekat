import pg from "pg";
import { describe, expect, it } from "vitest";
import { APP_ROLE, runtimeDatabaseUrl } from "./runtime-role.ts";

// A Neon-style owner URL (the host is an example, nothing connects).
const OWNER = "postgresql://neondb_owner:owner-secret@ep-quiet-sky-123456.eu-central-1.aws.neon.tech/mojgrad_demo?sslmode=require&channel_binding=require";
// Render's generateValue gives base64: "+", "/" and "=" must survive the URL.
const PASSWORD = "Zm9v+YmFy/YmF6==";

describe("runtime role connection string (scripts/prepare-production.ts)", () => {
  it("T-DEPLOY-03: keeps the owner's host, database and options, with the runtime role's credentials only", () => {
    const result = runtimeDatabaseUrl(OWNER, PASSWORD);
    const url = new URL(result);
    expect(url.username).toBe(APP_ROLE);
    expect(url.host).toBe("ep-quiet-sky-123456.eu-central-1.aws.neon.tech");
    expect(url.pathname).toBe("/mojgrad_demo");
    expect(url.searchParams.get("channel_binding")).toBe("require");
    expect(result).not.toContain("owner-secret");
    expect(result).not.toContain("neondb_owner");
  });

  it("T-DEPLOY-03: pg reads back the exact password and checks the server certificate", () => {
    const client = new pg.Client({ connectionString: runtimeDatabaseUrl(OWNER, PASSWORD) });
    expect(client.user).toBe(APP_ROLE);
    expect(client.password).toBe(PASSWORD);
    expect(new URL(runtimeDatabaseUrl(OWNER, PASSWORD)).searchParams.get("sslmode")).toBe("verify-full");
  });

  it("T-DEPLOY-03: leaves a local URL without TLS as it is", () => {
    const url = new URL(runtimeDatabaseUrl("postgresql://owner:pw@127.0.0.1:5434/mojgrad_demo", "x"));
    expect(url.searchParams.has("sslmode")).toBe(false);
    expect(new URL(runtimeDatabaseUrl("postgresql://owner:pw@db/x?sslmode=disable", "x")).searchParams.get("sslmode")).toBe("disable");
  });
});
