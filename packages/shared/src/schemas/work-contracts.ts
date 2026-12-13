// Field workers and their tasks (Phase 14.4, docs/API_DESIGN.md §5.20, ARCHITECTURE ADR 026).
import { z } from "zod";
import { LIMITS } from "../constants";
import { REPORT_STATUSES, WORK_TASK_CANCEL_REASONS, WORK_TASK_STATES } from "../enums";
import { displayNameSchema } from "./auth";
import { imageRefSchema, isoDateTime } from "./common";
import { categoryRefSchema } from "./reports";

const email = z.string().trim().toLowerCase().max(LIMITS.email.max).pipe(z.email());
/** The invitation link's token: 32 random bytes, base64url. */
const invitationToken = z.string().min(20).max(200);
const optionalNote = (max: number) => z.string().trim().max(max).optional();

// ── Workers and invitations (an institution admin) ──────────────────────────────────────────────

export const workerInvitationBodySchema = z.strictObject({ email }).meta({ id: "WorkerInvitationBody" });
export type WorkerInvitationBody = z.infer<typeof workerInvitationBodySchema>;

export const workerSchema = z
  .strictObject({
    membershipId: z.uuid(),
    displayName: z.string(),
    joinedAt: isoDateTime,
    /** Open, returned and submitted tasks. */
    activeTasks: z.int().min(0),
    /** Only for the institution's admins, and only for an account this institution made (ADR 030). */
    madeAccount: z
      .strictObject({
        /** The address the worker signs in with. */
        email: z.string(),
        /** The worker has not chosen their own password and accepted the terms yet. */
        awaitingFirstSignIn: z.boolean(),
        /** While the account awaits its first sign-in: until when the temporary password works. */
        temporaryPasswordExpiresAt: isoDateTime.nullable(),
        temporaryPasswordExpired: z.boolean(),
      })
      .nullable(),
  })
  .meta({ id: "Worker" });
export type Worker = z.infer<typeof workerSchema>;

export const workerInvitationSchema = z
  .strictObject({
    id: z.uuid(),
    email: z.string(),
    invitedBy: z.string(),
    createdAt: isoDateTime,
    expiresAt: isoDateTime,
    /** Past its expiry: it can no longer be accepted, only revoked or sent again. */
    expired: z.boolean(),
  })
  .meta({ id: "WorkerInvitation" });
export type WorkerInvitation = z.infer<typeof workerInvitationSchema>;

/** `POST /institutions/:slug/worker-accounts` (ADR 030): the institution admin makes a field worker's account. */
export const workerAccountBodySchema = z.strictObject({ displayName: displayNameSchema, email }).meta({ id: "WorkerAccountBody" });
export type WorkerAccountBody = z.infer<typeof workerAccountBodySchema>;

/**
 * A made account's sign-in details, answered once to the admin who made the account or asked for a new temporary
 * password (ADR 030). The temporary password is never stored in clear and never sent by e-mail.
 */
export const workerAccountCredentialsSchema = z
  .strictObject({
    membershipId: z.uuid(),
    displayName: z.string(),
    email: z.string(),
    temporaryPassword: z.string(),
    expiresAt: isoDateTime,
  })
  .meta({ id: "WorkerAccountCredentials" });
export type WorkerAccountCredentials = z.infer<typeof workerAccountCredentialsSchema>;

export const institutionWorkersSchema = z
  .strictObject({
    workers: z.array(workerSchema),
    /** Open invitations; empty unless the caller administers the institution. */
    invitations: z.array(workerInvitationSchema),
    canManage: z.boolean(),
  })
  .meta({ id: "InstitutionWorkers" });
export type InstitutionWorkers = z.infer<typeof institutionWorkersSchema>;

// ── Accepting an invitation (the invitee) ───────────────────────────────────────────────────────

export const workerInvitationTokenBodySchema = z.strictObject({ token: invitationToken }).meta({ id: "WorkerInvitationTokenBody" });

export const workerInvitationPreviewSchema = z
  .strictObject({
    institution: z.strictObject({ slug: z.string(), name: z.string(), cityName: z.string() }),
    email: z.string(),
    expiresAt: isoDateTime,
  })
  .meta({ id: "WorkerInvitationPreview" });
export type WorkerInvitationPreview = z.infer<typeof workerInvitationPreviewSchema>;

export const workerInvitationAcceptedSchema = z
  .strictObject({ institution: z.strictObject({ slug: z.string(), name: z.string() }) })
  .meta({ id: "WorkerInvitationAccepted" });

// ── Tasks (officers of the report's institution) ────────────────────────────────────────────────

export const createWorkTaskBodySchema = z
  .strictObject({
    workerMembershipId: z.uuid(),
    instructions: z.string().trim().min(LIMITS.workTaskInstructions.min).max(LIMITS.workTaskInstructions.max),
    dueAt: isoDateTime.optional(),
    /** The status the officer saw; 409 REPORT_STATUS_CONFLICT when it changed meanwhile. */
    expectedStatus: z.enum(REPORT_STATUSES),
    /** Also move the report to IN_PROGRESS, when the lifecycle allows that step. */
    startWork: z.boolean().optional(),
  })
  .meta({ id: "CreateWorkTaskBody" });
export type CreateWorkTaskBody = z.infer<typeof createWorkTaskBodySchema>;

export const approveWorkTaskBodySchema = z
  .strictObject({
    expectedStatus: z.enum(REPORT_STATUSES),
    /** The public resolution note of the „Riješeno" step. */
    resolutionNote: z.string().trim().min(1).max(LIMITS.reason.max),
  })
  .meta({ id: "ApproveWorkTaskBody" });
export type ApproveWorkTaskBody = z.infer<typeof approveWorkTaskBodySchema>;

export const returnWorkTaskBodySchema = z
  .strictObject({ note: z.string().trim().min(LIMITS.workTaskReturnNote.min).max(LIMITS.workTaskReturnNote.max) })
  .meta({ id: "ReturnWorkTaskBody" });
export type ReturnWorkTaskBody = z.infer<typeof returnWorkTaskBodySchema>;

export const cancelWorkTaskBodySchema = z.strictObject({ note: optionalNote(LIMITS.workTaskNote.max) }).meta({ id: "CancelWorkTaskBody" });
export type CancelWorkTaskBody = z.infer<typeof cancelWorkTaskBodySchema>;

// ── Completing a task (the worker) ──────────────────────────────────────────────────────────────

export const submitWorkTaskBodySchema = z
  .strictObject({
    /** The worker's own RESOLUTION uploads, one to three. */
    imageIds: z
      .array(z.uuid())
      .min(LIMITS.workTaskImages.min)
      .max(LIMITS.workTaskImages.max)
      .refine((ids) => new Set(ids).size === ids.length, { message: "Ista fotografija je poslana dvaput." }),
    note: optionalNote(LIMITS.workTaskNote.max),
  })
  .meta({ id: "SubmitWorkTaskBody" });
export type SubmitWorkTaskBody = z.infer<typeof submitWorkTaskBodySchema>;

// ── Task views ──────────────────────────────────────────────────────────────────────────────────

const taskCore = {
  id: z.uuid(),
  state: z.enum(WORK_TASK_STATES),
  instructions: z.string(),
  dueAt: isoDateTime.nullable(),
  createdAt: isoDateTime,
  submittedAt: isoDateTime.nullable(),
  completionNote: z.string().nullable(),
  /** The worker's photos of the finished work (submitted, or attached to „Riješeno" once approved). */
  photos: z.array(imageRefSchema),
  reviewedAt: isoDateTime.nullable(),
  /** Why the work was sent back; also kept after a later approval. */
  reviewNote: z.string().nullable(),
  cancelledAt: isoDateTime.nullable(),
  cancelReason: z.enum(WORK_TASK_CANCEL_REASONS).nullable(),
  /** The task belongs to a simulated institution: shown with the „Simulacija" label. */
  simulated: z.boolean(),
};

/** What officers of the task's institution see (the workspace). Worker names never reach public views. */
export const workTaskSchema = z
  .strictObject({
    ...taskCore,
    report: z.strictObject({ id: z.uuid(), number: z.int().positive(), title: z.string(), status: z.enum(REPORT_STATUSES) }),
    institution: z.strictObject({ id: z.uuid(), slug: z.string(), name: z.string() }),
    worker: z.strictObject({ membershipId: z.uuid(), displayName: z.string(), active: z.boolean() }),
    createdBy: z.string(),
    reviewedBy: z.string().nullable(),
    cancelNote: z.string().nullable(),
    permissions: z.strictObject({ canReview: z.boolean(), canCancel: z.boolean() }),
  })
  .meta({ id: "WorkTask" });
export type WorkTask = z.infer<typeof workTaskSchema>;

export const reportWorkTasksSchema = z
  .strictObject({
    tasks: z.array(workTaskSchema),
    /** Workers the caller can assign this report to: active workers of the report's institution, when the caller is its staff. */
    workers: z.array(z.strictObject({ membershipId: z.uuid(), displayName: z.string(), activeTasks: z.int().min(0) })),
    /** Whether the caller may create a task now (assigned institution, a status that takes work, no active task). */
    canCreate: z.boolean(),
  })
  .meta({ id: "ReportWorkTasks" });
export type ReportWorkTasks = z.infer<typeof reportWorkTasksSchema>;

/**
 * The command centre's field-work card (Phase 14.5): active tasks of the staff member's institutions in one city,
 * by state and per worker. Workers with nothing active are left out.
 */
export const workSummarySchema = z
  .strictObject({
    submitted: z.int().min(0),
    open: z.int().min(0),
    returned: z.int().min(0),
    workers: z.array(
      z.strictObject({
        membershipId: z.uuid(),
        displayName: z.string(),
        institutionName: z.string(),
        submitted: z.int().min(0),
        open: z.int().min(0),
        returned: z.int().min(0),
      }),
    ),
  })
  .meta({ id: "WorkSummary" });
export type WorkSummary = z.infer<typeof workSummarySchema>;

export const workspaceTasksQuerySchema = z.strictObject({
  city: z.string().min(1).max(60).optional(),
  state: z.enum(WORK_TASK_STATES).optional(),
});

/** What the worker sees: the job, where it is and the report's own photos. */
export const myWorkTaskSchema = z
  .strictObject({
    ...taskCore,
    institution: z.strictObject({ slug: z.string(), name: z.string() }),
    report: z.strictObject({
      number: z.int().positive(),
      title: z.string(),
      description: z.string(),
      category: categoryRefSchema,
      addressText: z.string().nullable(),
      locationNote: z.string().nullable(),
      latitude: z.number(),
      longitude: z.number(),
      images: z.array(imageRefSchema),
    }),
    canSubmit: z.boolean(),
  })
  .meta({ id: "MyWorkTask" });
export type MyWorkTask = z.infer<typeof myWorkTaskSchema>;

export const myWorkTasksSchema = z
  .strictObject({
    /** Open, returned and submitted tasks, the soonest due first. */
    active: z.array(myWorkTaskSchema),
    /** Approved and cancelled tasks of the last 30 days, newest first. */
    recent: z.array(myWorkTaskSchema),
  })
  .meta({ id: "MyWorkTasks" });
export type MyWorkTasks = z.infer<typeof myWorkTasksSchema>;
