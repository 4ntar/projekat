import type { ScheduledJob } from "../../core/jobs/jobs.ts";
import type { AirQualityService } from "./air-quality.service.ts";

/** Every 30 minutes, while the API runs and a WAQI token is set (ARCHITECTURE §11.5). */
export function airQualityJobs(service: AirQualityService): ScheduledJob[] {
  if (!service.enabled) return [];
  return [{ name: "air-quality-refresh", cron: "5,35 * * * *", run: () => service.refreshAll() }];
}
