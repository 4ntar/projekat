// Community support vs operational priority (docs/ARCHITECTURE.md §10.1–10.2).
import type { AssessedSeverity, ReportSeverity } from "./enums";

export const SEVERITY_BAND: Readonly<Record<AssessedSeverity, number>> = {
  CRITICAL: 300,
  HIGH: 200,
  MEDIUM: 100,
  LOW: 0,
};

export const MAX_AGE_POINTS = 60;
export const MAX_SUPPORT_POINTS = 30;
const DAY_MS = 86_400_000;

export function netSupport(upvotes: number, downvotes: number): number {
  return upvotes - downvotes;
}

export interface PriorityInput {
  severity: ReportSeverity;
  categoryDefaultSeverity: AssessedSeverity;
  createdAt: Date;
  now: Date;
  upvotes: number;
  downvotes: number;
}

export interface PriorityBreakdown {
  score: number;
  severityEffective: AssessedSeverity;
  severityFromCategory: boolean;
  band: number;
  agePoints: number;
  supportPoints: number;
}

/**
 * The modifiers add up to at most 90, less than the 100-point gap between bands, so a more
 * severe band always outranks a less severe one, whatever the votes or age.
 */
export function priorityScore(input: PriorityInput): PriorityBreakdown {
  const severityFromCategory = input.severity === "UNASSESSED";
  const severityEffective: AssessedSeverity = severityFromCategory
    ? input.categoryDefaultSeverity
    : (input.severity as AssessedSeverity);
  const band = SEVERITY_BAND[severityEffective];
  const daysOpen = Math.max(0, Math.floor((input.now.getTime() - input.createdAt.getTime()) / DAY_MS));
  const agePoints = Math.min(MAX_AGE_POINTS, daysOpen);
  const support = Math.max(0, netSupport(input.upvotes, input.downvotes));
  const supportPoints = Math.min(MAX_SUPPORT_POINTS, Math.round(10 * Math.log10(1 + support)));
  return {
    score: band + agePoints + supportPoints,
    severityEffective,
    severityFromCategory,
    band,
    agePoints,
    supportPoints,
  };
}
