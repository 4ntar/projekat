import type { AppDeps } from "./app.ts";
import { resolveAppDeps } from "./app-deps.ts";
import type { AnyRoute } from "./core/http/define-route.ts";
import { authRoutes } from "./modules/auth/auth.routes.ts";
import { citiesRoutes } from "./modules/cities/cities.routes.ts";
import { geocodingRoutes } from "./modules/geocoding/geocoding.routes.ts";
import { mediaRoutes } from "./modules/media/media.routes.ts";
import { metaRoutes } from "./modules/meta/meta.routes.ts";
import { reportsRoutes } from "./modules/reports/reports.routes.ts";
import { usersRoutes } from "./modules/users/users.routes.ts";

/** Every /api/v1 route, in one list (drives Express, OpenAPI and the authz-matrix completeness test). */
export function buildRoutes(input: AppDeps): AnyRoute[] {
  const deps = resolveAppDeps(input);
  return [
    ...metaRoutes(deps),
    ...authRoutes(deps),
    ...usersRoutes(deps),
    ...citiesRoutes(deps),
    ...reportsRoutes(deps),
    ...mediaRoutes(deps),
    ...geocodingRoutes(deps),
  ];
}
