// Fills in the optional infrastructure dependencies from config, so callers (server, tests, the
// OpenAPI script) only pass what they want to replace, e.g. a fake geocoder in tests.
import type { AppDeps } from "./app.ts";
import { createStorage, type MediaStorage } from "./core/storage/storage.ts";
import { type AirQualityService, createAirQualityService } from "./modules/air-quality/air-quality.service.ts";
import { createGeocoder, type Geocoder } from "./modules/geocoding/geocoder.ts";
import { createPushService, type PushService } from "./modules/push/push.service.ts";

export type ResolvedAppDeps = AppDeps & { storage: MediaStorage; geocoder: Geocoder; airQuality: AirQualityService; push: PushService };

export function resolveAppDeps(deps: AppDeps): ResolvedAppDeps {
  if (deps.storage && deps.geocoder && deps.airQuality && deps.push) return deps as ResolvedAppDeps;
  return {
    ...deps,
    storage: deps.storage ?? createStorage(deps.config, deps.db),
    geocoder: deps.geocoder ?? createGeocoder(deps.config, { db: deps.db, clock: deps.clock, logger: deps.logger }),
    airQuality: deps.airQuality ?? createAirQualityService({ config: deps.config, db: deps.db, clock: deps.clock, logger: deps.logger }),
    push: deps.push ?? createPushService({ config: deps.config, db: deps.db, clock: deps.clock, logger: deps.logger }),
  };
}
