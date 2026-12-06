// Citizen initiative status rules (docs/IMPLEMENTATION_PLAN.md, Phase 12.1). Used by the API (service
// checks), the web (which buttons to offer) and the seed, so the rules exist in one place only.
import type { InitiativeStatus } from "./enums";

/** Allowed organiser transitions. COMPLETED and CANCELLED are final. */
export const INITIATIVE_TRANSITIONS: Readonly<Record<InitiativeStatus, readonly InitiativeStatus[]>> = {
  OPEN: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const ACTIVE_INITIATIVE_STATUSES: readonly InitiativeStatus[] = ["OPEN", "SCHEDULED"];
export const PAST_INITIATIVE_STATUSES: readonly InitiativeStatus[] = ["COMPLETED", "CANCELLED"];

export const canTransitionInitiative = (from: InitiativeStatus, to: InitiativeStatus): boolean =>
  INITIATIVE_TRANSITIONS[from].includes(to);

/** Support, sign-ups, edits and organiser updates are possible only while the initiative is active. */
export const isInitiativeActive = (status: InitiativeStatus): boolean => ACTIVE_INITIATIVE_STATUSES.includes(status);

/** SCHEDULED needs a start time; the end, when given, cannot precede the start. */
export function initiativeScheduleProblem(
  status: InitiativeStatus,
  eventStartAt: Date | null,
  eventEndAt: Date | null,
): "start_required" | "end_before_start" | null {
  if (eventStartAt && eventEndAt && eventEndAt.getTime() < eventStartAt.getTime()) return "end_before_start";
  if (status === "SCHEDULED" && !eventStartAt) return "start_required";
  return null;
}
