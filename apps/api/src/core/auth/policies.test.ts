import { REPORT_STATUSES, type ContentState, type ReportStatus } from "@mojgrad/shared";
import { describe, expect, it } from "vitest";
import type { Actor } from "./actor.ts";
import { reportPolicy, type ReportPolicyTarget } from "./policies.ts";

const CITY = "00000000-0000-7000-8000-000000000001";
const OTHER_CITY = "00000000-0000-7000-8000-000000000002";
const NOW = new Date("2026-11-29T12:00:00.000Z");
const ctx = { mailEnabled: true, now: NOW };

function actor(overrides: Partial<Actor> = {}): Actor {
  return {
    userId: "00000000-0000-7000-8000-0000000000aa",
    sessionId: "00000000-0000-7000-8000-0000000000bb",
    role: "CITIZEN",
    status: "ACTIVE",
    emailVerified: true,
    displayName: "Ana",
    mustChangePassword: false,
    memberships: [],
    workerMemberships: [],
    leadershipMemberships: [],
    staffCityIds: [],
    ...overrides,
  };
}

const author = actor({ userId: "00000000-0000-7000-8000-00000000a001" });
const citizen = actor();
const unverified = actor({ emailVerified: false });
const suspendedAuthor = actor({ userId: author.userId, status: "SUSPENDED" });
const staff = actor({ userId: "00000000-0000-7000-8000-00000000c001", staffCityIds: [CITY] });
const otherStaff = actor({ userId: "00000000-0000-7000-8000-00000000c002", staffCityIds: [OTHER_CITY] });
const moderator = actor({ userId: "00000000-0000-7000-8000-00000000d001", role: "MODERATOR" });
const superAdmin = actor({ userId: "00000000-0000-7000-8000-00000000e001", role: "SUPER_ADMIN" });

const report = (status: ReportStatus = "SUBMITTED", contentState: ContentState = "VISIBLE", resolvedAt: Date | null = null): ReportPolicyTarget => ({
  authorId: author.userId,
  cityId: CITY,
  status,
  contentState,
  resolvedAt,
});

describe("reportPolicy.read", () => {
  it("everyone reads visible reports", () => {
    for (const a of [null, citizen, author, staff, otherStaff, moderator]) expect(reportPolicy.read(a, report())).toBe(true);
  });
  it.each(["HIDDEN", "DELETED"] as const)("%s: only the author, staff of the city and moderators", (state) => {
    const r = report("SUBMITTED", state);
    expect([null, citizen, otherStaff].map((a) => reportPolicy.read(a, r))).toEqual([false, false, false]);
    expect([author, staff, moderator, superAdmin].map((a) => reportPolicy.read(a, r))).toEqual([true, true, true, true]);
  });
});

describe("reportPolicy.edit / delete / addImages", () => {
  it("the author edits and deletes only while SUBMITTED and visible", () => {
    for (const status of REPORT_STATUSES) {
      expect(reportPolicy.edit(author, report(status))).toBe(status === "SUBMITTED");
      expect(reportPolicy.delete(author, report(status))).toBe(status === "SUBMITTED");
    }
    expect(reportPolicy.edit(author, report("SUBMITTED", "HIDDEN"))).toBe(false);
    expect(reportPolicy.edit(suspendedAuthor, report())).toBe(false);
    for (const a of [null, citizen, staff, moderator, superAdmin]) expect(reportPolicy.edit(a, report())).toBe(false);
  });

  it("the author adds photos while the report is not terminal", () => {
    const allowed = REPORT_STATUSES.filter((s) => reportPolicy.addImages(author, report(s)));
    expect(allowed).toEqual(["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "PLANNED", "IN_PROGRESS", "REOPENED"]);
    expect(reportPolicy.addImages(citizen, report())).toBe(false);
  });
});

describe("reportPolicy citizen actions", () => {
  it("voting: verified, not the author, open and visible", () => {
    expect(reportPolicy.vote(citizen, report(), ctx)).toBe(true);
    expect(reportPolicy.vote(author, report(), ctx)).toBe(false);
    expect(reportPolicy.vote(unverified, report(), ctx)).toBe(false);
    expect(reportPolicy.vote(unverified, report(), { ...ctx, mailEnabled: false })).toBe(true);
    expect(reportPolicy.vote(null, report(), ctx)).toBe(false);
    for (const s of ["RESOLVED", "REJECTED", "DUPLICATE"] as const) expect(reportPolicy.vote(citizen, report(s), ctx)).toBe(false);
  });

  it("commenting and flagging", () => {
    expect(reportPolicy.comment(author, report(), ctx)).toBe(true);
    expect(reportPolicy.comment(citizen, report("RESOLVED"), ctx)).toBe(true);
    expect(reportPolicy.comment(citizen, report("SUBMITTED", "HIDDEN"), ctx)).toBe(false);
    expect(reportPolicy.flag(citizen, report(), ctx)).toBe(true);
    expect(reportPolicy.flag(author, report(), ctx)).toBe(false);
  });

  it("resolution feedback only on RESOLVED reports within 30 days", () => {
    const day = 86_400_000;
    expect(reportPolicy.giveFeedback(citizen, report("RESOLVED", "VISIBLE", new Date(NOW.getTime() - 29 * day)), ctx)).toBe(true);
    expect(reportPolicy.giveFeedback(author, report("RESOLVED", "VISIBLE", new Date(NOW.getTime() - day)), ctx)).toBe(true);
    expect(reportPolicy.giveFeedback(citizen, report("RESOLVED", "VISIBLE", new Date(NOW.getTime() - 31 * day)), ctx)).toBe(false);
    expect(reportPolicy.giveFeedback(citizen, report("IN_PROGRESS"), ctx)).toBe(false);
  });

  it("managing: staff of the report's city only (a Super Admin role is not a membership)", () => {
    expect(reportPolicy.manage(staff, report())).toBe(true);
    expect(reportPolicy.manage(otherStaff, report())).toBe(false);
    expect(reportPolicy.manage(superAdmin, report())).toBe(false);
    expect(reportPolicy.manage(moderator, report())).toBe(false);
  });
});
