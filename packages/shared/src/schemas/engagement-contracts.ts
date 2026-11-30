// Phase 5 contracts: votes, follow/save, comments (docs/API_DESIGN.md §5.7–5.8, §6.4).
import { z } from "zod";
import { LIMITS } from "../constants";
import { CONTENT_STATES, FEEDBACK_TYPES } from "../enums";
import { authorRefSchema, institutionRefSchema, isoDateTime } from "./common";

export const voteBodySchema = z.strictObject({ value: z.union([z.literal(1), z.literal(-1)]) });
export type VoteBody = z.infer<typeof voteBodySchema>;

export const voteResultSchema = z
  .strictObject({
    myVote: z.union([z.literal(1), z.literal(-1)]).nullable(),
    upvoteCount: z.int().min(0),
    downvoteCount: z.int().min(0),
    net: z.int(),
  })
  .meta({ id: "VoteResult" });
export type VoteResult = z.infer<typeof voteResultSchema>;

export const commentPermissionsSchema = z.strictObject({
  canEdit: z.boolean(),
  canDelete: z.boolean(),
  canReply: z.boolean(),
  canFlag: z.boolean(),
});

const commentBase = z.strictObject({
  id: z.uuid(),
  body: z.string().nullable(),
  state: z.enum(CONTENT_STATES),
  author: authorRefSchema,
  isOfficial: z.boolean(),
  institution: institutionRefSchema.nullable(),
  officerName: z.string().nullable(),
  parentId: z.uuid().nullable(),
  replyCount: z.int().min(0),
  createdAt: isoDateTime,
  editedAt: isoDateTime.nullable(),
  permissions: commentPermissionsSchema,
});

export const commentSchema = commentBase.extend({ replies: z.array(commentBase).optional() }).meta({ id: "Comment" });
export type Comment = z.infer<typeof commentSchema>;

export const commentsQuerySchema = z.strictObject({
  cursor: z.string().max(500).optional(),
  parentId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createCommentBodySchema = z.strictObject({
  body: z.string().trim().min(LIMITS.comment.min).max(LIMITS.comment.max),
  parentId: z.uuid().optional(),
  /** Staff only: post as the institution (official response). */
  asOfficial: z.boolean().optional(),
  institutionId: z.uuid().optional(),
});
export type CreateCommentBody = z.infer<typeof createCommentBodySchema>;

export const updateCommentBodySchema = z.strictObject({ body: z.string().trim().min(LIMITS.comment.min).max(LIMITS.comment.max) });
export type UpdateCommentBody = z.infer<typeof updateCommentBodySchema>;

/** Citizen feedback on a resolution (RESOLVED only, once per cycle, within the window). */
export const resolutionFeedbackBodySchema = z.strictObject({
  type: z.enum(FEEDBACK_TYPES),
  comment: z.string().trim().max(1000).optional(),
});
export type ResolutionFeedbackBody = z.infer<typeof resolutionFeedbackBodySchema>;
