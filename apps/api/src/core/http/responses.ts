import { problemSchema } from "@mojgrad/shared";
import { z } from "zod";
import type { ResponseSpec } from "./define-route.ts";

/** `{ data: T }` envelope used by every success response (docs/API_DESIGN.md §2.1). */
export const envelope = <T extends z.ZodType>(schema: T) => z.strictObject({ data: schema });

const PROBLEM_DESCRIPTIONS: Record<number, string> = {
  400: "Validation failed (Problem Details with field errors)",
  401: "Authentication required or session expired",
  403: "Not allowed (role, CSRF, origin, e-mail verification)",
  404: "Not found",
  409: "Conflicts with the current state",
  413: "Payload too large",
  415: "Unsupported media type",
  422: "Business rule violated",
  429: "Rate limited (Retry-After header)",
  503: "Dependency unavailable",
};

export function problems(...statuses: number[]): Record<number, ResponseSpec> {
  return Object.fromEntries(statuses.map((s) => [s, { description: PROBLEM_DESCRIPTIONS[s] ?? "Error", schema: problemSchema }]));
}

export const statusOnly = (status: string) => z.strictObject({ data: z.strictObject({ status: z.literal(status) }) });
