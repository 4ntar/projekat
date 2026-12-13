import type { ScheduledJob } from "../../core/jobs/jobs.ts";
import type { PushService } from "./push.service.ts";

/**
 * Scheduled pushes (ADR 028), while the API runs and VAPID keys are set: the air alert after each air
 * quality refresh (that job runs at :05 and :35, so only while air quality is on), and staff's morning
 * summary, checked hourly and sent on weekdays from 07:00 local time.
 */
export function pushJobs(push: PushService, options: { airQuality: boolean }): ScheduledJob[] {
  if (!push.enabled) return [];
  return [
    ...(options.airQuality ? [{ name: "push-air-alerts", cron: "15,45 * * * *", run: () => push.airAlerts() }] : []),
    { name: "push-overdue-digest", cron: "2 * * * *", run: () => push.overdueDigest() },
  ];
}
