import type { AppDeps } from "./app.ts";
import { resolveAppDeps } from "./app-deps.ts";
import type { AnyRoute } from "./core/http/define-route.ts";
import { adminRoutes } from "./modules/admin/admin.routes.ts";
import { airQualityRoutes } from "./modules/air-quality/air-quality.routes.ts";
import { analyticsRoutes } from "./modules/analytics/analytics.routes.ts";
import { authRoutes } from "./modules/auth/auth.routes.ts";
import { citiesRoutes } from "./modules/cities/cities.routes.ts";
import { engagementRoutes } from "./modules/engagement/engagement.routes.ts";
import { geocodingRoutes } from "./modules/geocoding/geocoding.routes.ts";
import { initiativesRoutes } from "./modules/initiatives/initiatives.routes.ts";
import { institutionsRoutes } from "./modules/institutions/institutions.routes.ts";
import { leadershipRoutes } from "./modules/leadership/leadership.routes.ts";
import { lifecycleRoutes } from "./modules/lifecycle/lifecycle.routes.ts";
import { mediaRoutes } from "./modules/media/media.routes.ts";
import { metaRoutes } from "./modules/meta/meta.routes.ts";
import { moderationRoutes } from "./modules/moderation/moderation.routes.ts";
import { newsRoutes } from "./modules/news/news.routes.ts";
import { notificationsRoutes } from "./modules/notifications/notifications.routes.ts";
import { pushRoutes } from "./modules/push/push.routes.ts";
import { reportsRoutes } from "./modules/reports/reports.routes.ts";
import { usersRoutes } from "./modules/users/users.routes.ts";
import { workspaceRoutes } from "./modules/workspace/workspace.routes.ts";
import { workRoutes } from "./modules/work/work.routes.ts";

/** Every /api/v1 route, in one list (drives Express, OpenAPI and the authz-matrix completeness test). */
export function buildRoutes(input: AppDeps): AnyRoute[] {
  const deps = resolveAppDeps(input);
  return [
    ...metaRoutes(deps),
    ...authRoutes(deps),
    ...usersRoutes(deps),
    ...citiesRoutes(deps),
    ...reportsRoutes(deps),
    ...engagementRoutes(deps),
    ...initiativesRoutes(deps),
    ...lifecycleRoutes(deps),
    ...workspaceRoutes(deps),
    ...workRoutes(deps),
    ...leadershipRoutes(deps),
    ...mediaRoutes(deps),
    ...geocodingRoutes(deps),
    ...institutionsRoutes(deps),
    ...analyticsRoutes(deps),
    ...airQualityRoutes(deps),
    ...notificationsRoutes(deps),
    ...pushRoutes(deps),
    ...moderationRoutes(deps),
    ...newsRoutes(deps),
    ...adminRoutes(deps),
  ];
}
