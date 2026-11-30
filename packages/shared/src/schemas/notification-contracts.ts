// In-app notifications (docs/API_DESIGN.md §5.10, §6.6).
import { z } from "zod";
import { NOTIFICATION_TYPES } from "../enums";
import { isoDateTime } from "./common";

export const notificationSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.enum(NOTIFICATION_TYPES),
    createdAt: isoDateTime,
    readAt: isoDateTime.nullable(),
    report: z.strictObject({ id: z.uuid(), number: z.int().positive(), title: z.string() }).nullable(),
    data: z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
    href: z.string(),
  })
  .meta({ id: "Notification" });
export type AppNotification = z.infer<typeof notificationSchema>;

export const notificationsQuerySchema = z.strictObject({
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
