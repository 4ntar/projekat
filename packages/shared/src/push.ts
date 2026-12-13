// Web Push (Phase 14.6, ADR 028, owner decision Q21): the kinds a person turns on in „Obavještenja na
// telefonu", and which in-app notifications become a push. The API applies these rules; the settings
// screen lists the same kinds.
import type { NotificationType } from "./enums";

export const PUSH_KINDS = ["reports", "work", "air", "announcements"] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** Q21: own and followed reports and field work on, air alerts and announcements off, until the person changes them. */
export const PUSH_DEFAULTS: Readonly<Record<PushKind, boolean>> = { reports: true, work: true, air: false, announcements: false };

/** An air alert goes out when a city's highest station reaches this index („Nezdravo", ARCHITECTURE §11.5). */
export const PUSH_AIR_ALERT_AQI = 151;

/** How long a push service keeps an undelivered message, and how old an event may be to still become a push. */
export const PUSH_TTL_SECONDS = 24 * 3600;

/** Staff get the summary of overdue reports on weekdays, the first time the job runs between these local hours. */
export const PUSH_DIGEST_FIRST_HOUR = 7;
export const PUSH_DIGEST_LAST_HOUR = 11;

/** Devices per person that receive pushes; a new one beyond this replaces the one used longest ago. */
export const PUSH_MAX_DEVICES = 10;

/**
 * The push kind of an in-app notification, or null when it stays in the app (Q21): status changes and
 * official responses on own and followed reports; for field workers a new or returned task, for staff a
 * task that waits for review. Notifications never name their own actor, so neither do pushes.
 */
export function pushKindOf(type: NotificationType): PushKind | null {
  switch (type) {
    case "REPORT_STATUS_CHANGED":
    case "REPORT_OFFICIAL_RESPONSE":
      return "reports";
    case "WORK_TASK_ASSIGNED":
    case "WORK_TASK_RETURNED":
    case "WORK_TASK_SUBMITTED":
      return "work";
    default:
      return null;
  }
}
