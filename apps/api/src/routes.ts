import type { AppDeps } from "./app.ts";
import type { AnyRoute } from "./core/http/define-route.ts";
import { metaRoutes } from "./modules/meta/meta.routes.ts";

/** Every /api/v1 route, in one list (drives Express, OpenAPI and the authz-matrix completeness test). */
export function buildRoutes(deps: AppDeps): AnyRoute[] {
  return [...metaRoutes(deps)];
}
