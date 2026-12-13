// Municipal workspace and lifecycle contracts (docs/API_DESIGN.md §5.7 staff routes, §5.14, §7).
import { z } from "zod";
import { LIMITS } from "../constants";
import { FEEDBACK_TYPES, INSTITUTION_VERIFICATIONS, REPORT_SEVERITIES, REPORT_STATUSES, STAFF_MEMBERSHIP_ROLES } from "../enums";
import { ACTIVE_STATUSES } from "../lifecycle";
import { authorRefSchema, institutionRefSchema, isoDateTime, pageMetaSchema } from "./common";
import { categoryRefSchema } from "./reports";
import { workSummarySchema } from "./work-contracts";

const csvList = <T extends z.ZodType<unknown, string>>(item: T) =>
  z
    .string()
    .transform((s) =>
      s
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(z.array(item).max(20));

export const workspaceContextSchema = z
  .strictObject({
    memberships: z.array(
      z.strictObject({
        membershipId: z.uuid(),
        role: z.enum(STAFF_MEMBERSHIP_ROLES),
        title: z.string().nullable(),
        institution: z.strictObject({ id: z.uuid(), slug: z.string(), name: z.string(), verification: z.enum(INSTITUTION_VERIFICATIONS) }),
        department: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
        city: z.strictObject({ slug: z.string(), name: z.string() }),
      }),
    ),
    /**
     * The staff member's area per city (Phase 15.2): the top units of their institutions' jurisdictions there. A city
     * is listed only when every one of their institutions in it has a jurisdiction; otherwise the whole city is theirs.
     */
    areas: z.array(z.strictObject({ citySlug: z.string(), units: z.array(z.strictObject({ id: z.uuid(), name: z.string() })).min(1) })),
    /** Institutions of the actor's cities a report can be assigned to (with departments). */
    assignable: z.array(
      z.strictObject({
        id: z.uuid(),
        slug: z.string(),
        name: z.string(),
        citySlug: z.string(),
        departments: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
      }),
    ),
  })
  .meta({ id: "WorkspaceContext" });
export type WorkspaceContext = z.infer<typeof workspaceContextSchema>;

export const workspaceOverviewSchema = z
  .strictObject({
    incomingToday: z.int().min(0),
    incomingWeek: z.int().min(0),
    unassigned: z.int().min(0),
    overdue: z.int().min(0),
    awaitingFirstResponse: z.int().min(0),
    pendingReopenRequests: z.int().min(0),
    possibleDuplicates: z.int().min(0),
    /** The command centre (Phase 14.5): reports now assigned to the staff member's institutions in this city. */
    mine: z.strictObject({
      institutions: z.array(z.strictObject({ slug: z.string(), name: z.string() })),
      open: z.int().min(0),
      overdue: z.int().min(0),
      /** Open reports by status, in lifecycle order; statuses with none are left out. */
      byStatus: z.array(z.strictObject({ status: z.enum(ACTIVE_STATUSES), count: z.int().min(1) })),
    }),
    /**
     * „Moje područje" (Phase 15.2): every visible report in the staff member's area (their institutions'
     * jurisdiction units and every unit below them) or assigned to their institutions, whatever its status.
     * Null when the actor has no area in this city (a city-wide institution).
     */
    area: z
      .strictObject({
        units: z.array(z.strictObject({ id: z.uuid(), name: z.string() })).min(1),
        total: z.int().min(0),
        open: z.int().min(0),
        overdue: z.int().min(0),
        resolved: z.int().min(0),
        /** Every status, in lifecycle order; statuses with none are left out. */
        byStatus: z.array(z.strictObject({ status: z.enum(REPORT_STATUSES), count: z.int().min(1) })),
      })
      .nullable(),
    /** Field work of those institutions; null when they have no workers and no active tasks. */
    fieldWork: workSummarySchema.nullable(),
    /** Citizens' answers to „Je li riješeno?" on reports assigned to those institutions, in the last `days` days. */
    feedback: z.strictObject({
      days: z.int().positive(),
      confirmed: z.int().min(0),
      notResolved: z.int().min(0),
      /** The latest answers with a comment, newest first (at most five). */
      latest: z.array(
        z.strictObject({
          id: z.uuid(),
          reportNumber: z.int().positive(),
          reportTitle: z.string(),
          type: z.enum(FEEDBACK_TYPES),
          comment: z.string(),
          createdAt: isoDateTime,
        }),
      ),
    }),
  })
  .meta({ id: "WorkspaceOverview" });
export type WorkspaceOverview = z.infer<typeof workspaceOverviewSchema>;

export const WORKSPACE_ASSIGNED = ["me", "my_institution", "unassigned", "any"] as const;
/** `mine`: the staff member's area or assigned to their institutions (Phase 15.2); without an area, the whole city. */
export const WORKSPACE_AREAS = ["mine"] as const;
export const WORKSPACE_SORTS = ["priority", "oldest", "newest", "due"] as const;

export const workspaceReportsQuerySchema = z.strictObject({
  city: z.string().min(1).max(60),
  status: csvList(z.enum(REPORT_STATUSES)).optional(),
  category: csvList(z.string().min(1).max(60)).optional(),
  severity: csvList(z.enum(REPORT_SEVERITIES)).optional(),
  assigned: z.enum(WORKSPACE_ASSIGNED).default("any"),
  area: z.enum(WORKSPACE_AREAS).optional(),
  institution: z.string().max(120).optional(),
  department: z.uuid().optional(),
  minAgeDays: z.coerce.number().int().min(0).max(3650).optional(),
  /** Only reports past their estimated resolution date (active ones: ARCHITECTURE §10.3 "Overdue"). */
  overdue: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  q: z.string().trim().min(LIMITS.searchQuery.min).max(LIMITS.searchQuery.max).optional(),
  sort: z.enum(WORKSPACE_SORTS).default("priority"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(LIMITS.tablePageSize.max).default(LIMITS.tablePageSize.default),
});
export type WorkspaceReportsQuery = z.input<typeof workspaceReportsQuerySchema>;

export const priorityBreakdownSchema = z.strictObject({
  score: z.number(),
  band: z.number(),
  severityEffective: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  severityFromCategory: z.boolean(),
  agePoints: z.number(),
  supportPoints: z.number(),
});

export const workspaceReportRowSchema = z
  .strictObject({
    id: z.uuid(),
    number: z.int().positive(),
    title: z.string(),
    category: categoryRefSchema,
    status: z.enum(REPORT_STATUSES),
    statusChangedAt: isoDateTime,
    severity: z.enum(REPORT_SEVERITIES),
    location: z.strictObject({ addressText: z.string().nullable(), adminUnit: z.strictObject({ id: z.uuid(), name: z.string() }).nullable() }),
    author: authorRefSchema,
    createdAt: isoDateTime,
    ageDays: z.int().min(0),
    estimatedResolutionAt: isoDateTime.nullable(),
    assignment: z
      .strictObject({ institution: institutionRefSchema, department: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(), dueAt: isoDateTime.nullable() })
      .nullable(),
    support: z.strictObject({ up: z.int().min(0), down: z.int().min(0), net: z.int() }),
    commentCount: z.int().min(0),
    priority: priorityBreakdownSchema,
    isDemo: z.boolean(),
  })
  .meta({ id: "WorkspaceReportRow" });
export type WorkspaceReportRow = z.infer<typeof workspaceReportRowSchema>;

export const workspaceReportsPageSchema = z.strictObject({ data: z.array(workspaceReportRowSchema), meta: pageMetaSchema });

/** `PATCH /reports/:id/status` (docs/API_DESIGN.md §7: expectedStatus guards concurrent edits). */
export const changeStatusBodySchema = z.strictObject({
  expectedStatus: z.enum(REPORT_STATUSES),
  toStatus: z.enum(REPORT_STATUSES),
  reason: z.string().trim().max(LIMITS.reason.max).optional(),
  isPublic: z.boolean().default(true),
  evidenceImageIds: z.array(z.uuid()).max(LIMITS.staffImagesPerTransition).default([]),
  duplicateOfId: z.uuid().optional(),
  estimatedResolutionAt: z.iso.datetime({ offset: true }).optional(),
});
export type ChangeStatusBody = z.input<typeof changeStatusBodySchema>;

export const triageBodySchema = z
  .strictObject({
    severity: z.enum(REPORT_SEVERITIES).optional(),
    categoryId: z.uuid().optional(),
    adminUnitId: z.uuid().nullable().optional(),
    estimatedResolutionAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Pošalji bar jednu izmjenu." });
export type TriageBody = z.input<typeof triageBodySchema>;

export const assignmentBodySchema = z.strictObject({
  institutionId: z.uuid(),
  departmentId: z.uuid().optional(),
  dueAt: z.iso.datetime({ offset: true }).optional(),
  note: z.string().trim().max(500).optional(),
});
export type AssignmentBody = z.input<typeof assignmentBodySchema>;

export const reopenRequestSchema = z
  .strictObject({
    feedbackId: z.uuid(),
    report: z.strictObject({ id: z.uuid(), number: z.int().positive(), title: z.string(), resolvedAt: isoDateTime.nullable() }),
    author: authorRefSchema,
    comment: z.string().nullable(),
    createdAt: isoDateTime,
  })
  .meta({ id: "ReopenRequest" });
export type ReopenRequest = z.infer<typeof reopenRequestSchema>;

export const reviewFeedbackBodySchema = z.strictObject({
  outcome: z.enum(["ACCEPT", "DECLINE"]),
  note: z.string().trim().min(1).max(LIMITS.reason.max),
});
export type ReviewFeedbackBody = z.infer<typeof reviewFeedbackBodySchema>;
