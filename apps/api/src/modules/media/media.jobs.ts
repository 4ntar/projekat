import type { ScheduledJob } from "../../core/jobs/jobs.ts";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { purgeExpiredPendingUploads } from "./media.service.ts";

/** Hourly: PENDING uploads that were never attached expire after 24 h (docs/ARCHITECTURE.md §7.4). */
export function mediaJobs(deps: Pick<ResolvedAppDeps, "db" | "storage" | "logger" | "clock">): ScheduledJob[] {
  return [
    {
      name: "purge-pending-uploads",
      cron: "17 * * * *",
      run: () => purgeExpiredPendingUploads(deps, deps.clock.now()),
    },
  ];
}
