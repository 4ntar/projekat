import { describe, expect, it } from "vitest";
import { REPORT_STATUSES, type ReportStatus } from "./enums";
import {
  ACCEPTED_STATUSES,
  allowedTransitions,
  canTransition,
  isActive,
  isTerminal,
  PROGRESS_ORDER,
  REFUSED_STATUSES,
  transitionRequirements,
} from "./lifecycle";

// Written independently of the implementation table on purpose: a change to the lifecycle
// must be a deliberate change to both (docs/ARCHITECTURE.md §9).
const EXPECTED: Record<ReportStatus, ReportStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "VERIFIED", "REJECTED", "DUPLICATE"],
  UNDER_REVIEW: ["VERIFIED", "REJECTED", "DUPLICATE"],
  VERIFIED: ["PLANNED", "IN_PROGRESS", "RESOLVED", "REJECTED", "DUPLICATE"],
  PLANNED: ["IN_PROGRESS", "RESOLVED", "VERIFIED"],
  IN_PROGRESS: ["RESOLVED", "PLANNED"],
  RESOLVED: ["REOPENED"],
  REOPENED: ["UNDER_REVIEW", "VERIFIED", "PLANNED", "IN_PROGRESS", "RESOLVED", "REJECTED", "DUPLICATE"],
  REJECTED: ["UNDER_REVIEW"],
  DUPLICATE: ["UNDER_REVIEW"],
};

describe("report lifecycle (T-LIFE-UNIT)", () => {
  for (const from of REPORT_STATUSES) {
    for (const to of REPORT_STATUSES) {
      const expected = EXPECTED[from].includes(to);
      it(`${from} → ${to} is ${expected ? "allowed" : "denied"}`, () => {
        expect(canTransition(from, to)).toBe(expected);
      });
    }
  }

  it("never allows a self-transition", () => {
    for (const s of REPORT_STATUSES) expect(canTransition(s, s)).toBe(false);
  });

  it("never allows a direct transition to SUBMITTED", () => {
    for (const s of REPORT_STATUSES) expect(canTransition(s, "SUBMITTED")).toBe(false);
  });

  it("only RESOLVED can be reopened", () => {
    for (const s of REPORT_STATUSES) {
      expect(canTransition(s, "REOPENED")).toBe(s === "RESOLVED");
    }
  });

  it("requires a reason for rejections, duplicates, reopenings, resolutions and backward moves", () => {
    expect(transitionRequirements("SUBMITTED", "REJECTED").reasonRequired).toBe(true);
    expect(transitionRequirements("UNDER_REVIEW", "DUPLICATE")).toEqual({
      reasonRequired: true,
      duplicateTargetRequired: true,
      backward: false,
    });
    expect(transitionRequirements("RESOLVED", "REOPENED").reasonRequired).toBe(true);
    expect(transitionRequirements("IN_PROGRESS", "RESOLVED").reasonRequired).toBe(true);
    expect(transitionRequirements("IN_PROGRESS", "PLANNED")).toMatchObject({ reasonRequired: true, backward: true });
    expect(transitionRequirements("PLANNED", "VERIFIED")).toMatchObject({ reasonRequired: true, backward: true });
    expect(transitionRequirements("REJECTED", "UNDER_REVIEW")).toMatchObject({ reasonRequired: true, backward: true });
  });

  it("does not require a reason for ordinary forward moves", () => {
    expect(transitionRequirements("SUBMITTED", "UNDER_REVIEW").reasonRequired).toBe(false);
    expect(transitionRequirements("VERIFIED", "IN_PROGRESS").reasonRequired).toBe(false);
    expect(transitionRequirements("PLANNED", "IN_PROGRESS").reasonRequired).toBe(false);
  });

  it("classifies terminal and active statuses consistently", () => {
    for (const s of REPORT_STATUSES) {
      expect(isTerminal(s) && isActive(s)).toBe(false);
      expect(isTerminal(s) || isActive(s)).toBe(true);
    }
    expect(allowedTransitions("RESOLVED")).toEqual(["REOPENED"]);
  });

  it("splits statuses into accepted, refused and awaiting review, with no overlap (recognitions)", () => {
    const accepted = new Set<ReportStatus>(ACCEPTED_STATUSES);
    const refused = new Set<ReportStatus>(REFUSED_STATUSES);
    const waiting = REPORT_STATUSES.filter((s) => !accepted.has(s) && !refused.has(s));
    expect(waiting).toEqual(["SUBMITTED", "UNDER_REVIEW"]);
    expect(ACCEPTED_STATUSES.filter((s) => refused.has(s))).toEqual([]);
    // Accepted statuses are all on the public timeline's path; the refused ones are its branch states.
    for (const s of ACCEPTED_STATUSES) expect(PROGRESS_ORDER[s]).not.toBeNull();
    for (const s of REFUSED_STATUSES) expect(PROGRESS_ORDER[s]).toBeNull();
  });
});
