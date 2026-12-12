import { describe, expect, it } from "vitest";
import { REPORT_STATUSES, WORK_TASK_STATES } from "./enums";
import { canTransition } from "./lifecycle";
import { canReviewWorkTask, canSubmitWorkTask, isActiveWorkTask, isWorkTaskOverdue, reportAcceptsWork, workStartsProgress } from "./work-tasks";

describe("T-WORK-01 field task rules", () => {
  it("takes work exactly in the statuses from which the report can be resolved", () => {
    const accepting = REPORT_STATUSES.filter(reportAcceptsWork);
    expect(accepting).toEqual(["VERIFIED", "PLANNED", "IN_PROGRESS", "REOPENED"]);
    for (const s of REPORT_STATUSES) expect(reportAcceptsWork(s)).toBe(canTransition(s, "RESOLVED"));
  });

  it("starts progress only where the lifecycle allows the step and the report is not already in progress", () => {
    expect(REPORT_STATUSES.filter(workStartsProgress)).toEqual(["VERIFIED", "PLANNED", "REOPENED"]);
    // Every status that starts progress also accepts work, so the step never leaves a task on a report that cannot take it.
    for (const s of REPORT_STATUSES.filter(workStartsProgress)) expect(reportAcceptsWork(s)).toBe(true);
  });

  it("lets the worker submit open and returned tasks, and the officer review submitted ones", () => {
    expect(WORK_TASK_STATES.filter(canSubmitWorkTask)).toEqual(["OPEN", "RETURNED"]);
    expect(WORK_TASK_STATES.filter(canReviewWorkTask)).toEqual(["SUBMITTED"]);
    expect(WORK_TASK_STATES.filter(isActiveWorkTask)).toEqual(["OPEN", "SUBMITTED", "RETURNED"]);
  });

  it("counts a task as overdue only while it is active and past its due time", () => {
    const now = new Date("2026-12-11T12:00:00+01:00");
    expect(isWorkTaskOverdue({ state: "OPEN", dueAt: "2026-12-11T11:59:00+01:00" }, now)).toBe(true);
    expect(isWorkTaskOverdue({ state: "RETURNED", dueAt: "2026-12-11T11:59:00+01:00" }, now)).toBe(true);
    expect(isWorkTaskOverdue({ state: "OPEN", dueAt: "2026-12-11T12:01:00+01:00" }, now)).toBe(false);
    expect(isWorkTaskOverdue({ state: "OPEN", dueAt: null }, now)).toBe(false);
    expect(isWorkTaskOverdue({ state: "APPROVED", dueAt: "2026-12-01T12:00:00+01:00" }, now)).toBe(false);
    expect(isWorkTaskOverdue({ state: "CANCELLED", dueAt: "2026-12-01T12:00:00+01:00" }, now)).toBe(false);
  });
});
