// Field tasks (Phase 14.4, ARCHITECTURE ADR 026): when a report can take field work and how a task moves.
// Shared by the API, the UI and the seed, like the report lifecycle it builds on.
import type { ReportStatus, WorkTaskState } from "./enums";
import { canTransition } from "./lifecycle";

/** Tasks that still wait for someone: the worker (OPEN, RETURNED) or the reviewing officer (SUBMITTED). A report has at most one. */
export const ACTIVE_WORK_TASK_STATES = ["OPEN", "SUBMITTED", "RETURNED"] as const satisfies readonly WorkTaskState[];

export const isActiveWorkTask = (state: WorkTaskState): boolean => (ACTIVE_WORK_TASK_STATES as readonly WorkTaskState[]).includes(state);

/** The worker may send the finished work (again, after a return). */
export const canSubmitWorkTask = (state: WorkTaskState): boolean => state === "OPEN" || state === "RETURNED";

/** Only submitted work can be approved or sent back. */
export const canReviewWorkTask = (state: WorkTaskState): boolean => state === "SUBMITTED";

/**
 * A report takes field work only while it can still be resolved from its status (VERIFIED, PLANNED, IN_PROGRESS,
 * REOPENED), because approving the work resolves it. When the report moves anywhere else (resolved without the
 * task, rejected, a duplicate, back to review), its active task is cancelled.
 */
export const reportAcceptsWork = (status: ReportStatus): boolean => canTransition(status, "RESOLVED");

/** Assigning work can also start it: the report moves to IN_PROGRESS when the lifecycle allows that step. */
export const workStartsProgress = (status: ReportStatus): boolean => status !== "IN_PROGRESS" && canTransition(status, "IN_PROGRESS");

/** An active task past its due time. */
export const isWorkTaskOverdue = (task: { state: WorkTaskState; dueAt: string | null }, now: Date): boolean =>
  isActiveWorkTask(task.state) && !!task.dueAt && Date.parse(task.dueAt) < now.getTime();
