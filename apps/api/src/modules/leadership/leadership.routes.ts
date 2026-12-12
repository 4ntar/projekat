// City and municipal leadership (Phase 14.5, docs/API_DESIGN.md §5.20, ADR 027): one read-only overview per city.
import { leadershipOverviewQuerySchema, leadershipOverviewSchema } from "@mojgrad/shared";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createLeadershipService } from "./leadership.service.ts";

export function leadershipRoutes(deps: ResolvedAppDeps) {
  const svc = createLeadershipService(deps);
  return [
    defineRoute({
      method: "get",
      path: "/leadership/cities/{citySlug}/overview",
      summary: "The city overview for its leadership (read-only)",
      description:
        "Open to an active LEADERSHIP membership in the city and to a Super Admin for any city. A municipal leader opens on their own municipality unless `unit` or `scope=city` says otherwise. Medians and shares are null below KPI_MIN_N.",
      tags: ["Leadership"],
      auth: "leadership",
      request: { params: z.object({ citySlug: z.string().min(1).max(60) }), query: leadershipOverviewQuerySchema },
      responses: { 200: { description: "Overview", schema: envelope(leadershipOverviewSchema) }, ...problems(400, 401, 403, 404) },
      handler: async ({ params, query, actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await svc.overview(actor!, params.citySlug, query) } };
      },
    }),
  ];
}
