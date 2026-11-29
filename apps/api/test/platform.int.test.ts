import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
afterAll(() => t.close());

describe("platform basics", () => {
  it("liveness probe answers without touching the database", async () => {
    const res = await request(t.app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("readiness probe checks the database (NFR-REL-02)", async () => {
    const res = await request(t.app).get("/api/health/ready");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ready", checks: { database: "ok" } });
  });

  it("readiness probe reports 503 when the database is unreachable (NFR-REL-02)", async () => {
    const broken = createTestApp({ DATABASE_URL: "postgresql://nobody:nothing@127.0.0.1:1/none" });
    try {
      const res = await request(broken.app).get("/api/health/ready");
      expect(res.status).toBe(503);
      expect(res.body.checks.database).toBe("unreachable");
    } finally {
      await broken.close();
    }
  });

  it("every response carries a request id (AC-OBS-01)", async () => {
    const res = await request(t.app).get("/api/v1/meta");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("unknown API routes return RFC 9457 Problem Details", async () => {
    const res = await request(t.app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 404, code: "NOT_FOUND", type: expect.stringContaining("not-found") });
    expect(res.body.requestId).toBe(res.headers["x-request-id"]);
  });

  it("malformed JSON is rejected with MALFORMED_REQUEST, not a stack trace", async () => {
    const res = await request(t.app)
      .post("/api/v1/meta")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("MALFORMED_REQUEST");
    expect(JSON.stringify(res.body)).not.toMatch(/at\s+\w+\s+\(/); // no stack frames
  });

  it("sets security headers on API responses (AC-SEC-03)", async () => {
    const res = await request(t.app).get("/api/v1/meta");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("serves the generated OpenAPI document", async () => {
    const res = await request(t.app).get("/api/v1/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.paths["/meta"]).toBeDefined();
  });
});
