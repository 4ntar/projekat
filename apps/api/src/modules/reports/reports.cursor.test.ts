import { describe, expect, it } from "vitest";
import { AppError } from "../../core/errors/app-error.ts";
import { decodeCursor, encodeCursor } from "./reports.cursor.ts";

const ID = "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a11";

describe("report cursors", () => {
  it("round-trip every sort mode", () => {
    expect(decodeCursor(encodeCursor("newest", ["2026-11-29T12:00:00.123Z"], ID), "newest")).toEqual({ key: ["2026-11-29T12:00:00.123Z"], id: ID });
    expect(decodeCursor(encodeCursor("most_supported", [-3, 4, "2026-11-01T00:00:00.000Z"], ID), "most_supported").key).toEqual([-3, 4, "2026-11-01T00:00:00.000Z"]);
    expect(decodeCursor(encodeCursor("nearby", [123.456789], ID), "nearby").key).toEqual([123.456789]);
  });

  it("are URL-safe", () => {
    expect(encodeCursor("newest", ["2026-11-29T12:00:00.000Z"], ID)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([
    ["garbage", "not-a-cursor!!"],
    ["wrong shape", Buffer.from(JSON.stringify({ s: "newest", k: [1], id: ID })).toString("base64url")],
    ["bad id", Buffer.from(JSON.stringify({ s: "newest", k: ["2026-11-29T12:00:00.000Z"], id: "x" })).toString("base64url")],
    ["extra keys", Buffer.from(JSON.stringify({ s: "newest", k: ["2026-11-29T12:00:00.000Z"], id: ID, admin: true })).toString("base64url")],
  ])("rejects a tampered cursor (%s) with 400", (_label, raw) => {
    expect(() => decodeCursor(raw, "newest")).toThrowError(AppError);
    try {
      decodeCursor(raw, "newest");
    } catch (err) {
      expect((err as AppError).status).toBe(400);
      expect((err as AppError).fieldErrors?.[0]?.path).toBe("query.cursor");
    }
  });

  it("rejects a cursor issued for another sort order", () => {
    const cursor = encodeCursor("newest", ["2026-11-29T12:00:00.000Z"], ID);
    expect(() => decodeCursor(cursor, "recently_resolved")).toThrowError(AppError);
  });
});
