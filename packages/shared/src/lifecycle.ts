// Report lifecycle: the single source of truth for API, UI and seed (docs/ARCHITECTURE.md §9).
import type { ReportStatus } from "./enums";

/** Statuses after which voting closes and the report no longer counts as active work. */
export const TERMINAL_STATUSES = ["RESOLVED", "REJECTED", "DUPLICATE"] as const satisfies readonly ReportStatus[];

/** "Aktivni" in every KPI (ARCHITECTURE §10.3). */
export const ACTIVE_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "PLANNED",
  "IN_PROGRESS",
  "REOPENED",
] as const satisfies readonly ReportStatus[];

/** "U procesu rješavanja" in every KPI. */
export const IN_PROGRESS_STATUSES = ["PLANNED", "IN_PROGRESS"] as const satisfies readonly ReportStatus[];

/** The service accepted the report: verified or any later step, reopened included (recognitions, Phase 12.3). */
export const ACCEPTED_STATUSES = ["VERIFIED", "PLANNED", "IN_PROGRESS", "RESOLVED", "REOPENED"] as const satisfies readonly ReportStatus[];

/** The service refused the report. The two statuses that are neither accepted nor refused are still waiting for review. */
export const REFUSED_STATUSES = ["REJECTED", "DUPLICATE"] as const satisfies readonly ReportStatus[];

const TRANSITIONS: Readonly<Record<ReportStatus, readonly ReportStatus[]>> = {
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

/** Moves that walk the lifecycle backwards and therefore need a public reason. */
const BACKWARD_MOVES: ReadonlySet<string> = new Set([
  "PLANNED>VERIFIED",
  "IN_PROGRESS>PLANNED",
  "REJECTED>UNDER_REVIEW",
  "DUPLICATE>UNDER_REVIEW",
]);

const REASON_REQUIRED_TARGETS: ReadonlySet<ReportStatus> = new Set([
  "REJECTED",
  "DUPLICATE",
  "REOPENED",
  "RESOLVED",
]);

export function isTerminal(status: ReportStatus): boolean {
  return (TERMINAL_STATUSES as readonly ReportStatus[]).includes(status);
}

export function isActive(status: ReportStatus): boolean {
  return (ACTIVE_STATUSES as readonly ReportStatus[]).includes(status);
}

export function allowedTransitions(from: ReportStatus): readonly ReportStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: ReportStatus, to: ReportStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export interface TransitionRequirements {
  /** A non-empty reason/note must accompany the change. For RESOLVED it is the public resolution note. */
  reasonRequired: boolean;
  /** DUPLICATE needs a canonical report id. */
  duplicateTargetRequired: boolean;
  /** The move goes backwards in the lifecycle. */
  backward: boolean;
}

export function transitionRequirements(from: ReportStatus, to: ReportStatus): TransitionRequirements {
  const backward = BACKWARD_MOVES.has(`${from}>${to}`);
  return {
    reasonRequired: backward || REASON_REQUIRED_TARGETS.has(to),
    duplicateTargetRequired: to === "DUPLICATE",
    backward,
  };
}

/** Forward progress order used by the public timeline ("journey"). Branch states map to null. */
export const PROGRESS_ORDER: Readonly<Record<ReportStatus, number | null>> = {
  SUBMITTED: 0,
  UNDER_REVIEW: 1,
  VERIFIED: 2,
  PLANNED: 3,
  IN_PROGRESS: 4,
  RESOLVED: 5,
  REOPENED: 1,
  REJECTED: null,
  DUPLICATE: null,
};

/** The milestones the public timeline shows as the "happy path". */
export const JOURNEY_MILESTONES = [
  "SUBMITTED",
  "VERIFIED",
  "IN_PROGRESS",
  "RESOLVED",
] as const satisfies readonly ReportStatus[];

/** The next milestone a citizen can expect (shown faintly at the end of the public timeline). */
export function nextExpectedStatus(status: ReportStatus): ReportStatus | null {
  if (isTerminal(status)) return null;
  const order = PROGRESS_ORDER[status] ?? 0;
  return JOURNEY_MILESTONES.find((m) => (PROGRESS_ORDER[m] ?? 0) > order) ?? null;
}
