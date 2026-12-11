// City air quality (Phase 14.2, docs/API_DESIGN.md §5.18). Public: the latest official readings only.
import { airQualitySchema } from "@mojgrad/shared";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";

const cityParams = z.object({ citySlug: z.string().min(1).max(60) });

export function airQualityRoutes(deps: Pick<ResolvedAppDeps, "airQuality">) {
  return [
    defineRoute({
      method: "get",
      path: "/air-quality/cities/{citySlug}",
      summary: "The latest air quality from the official stations in the city (WAQI)",
      description:
        "The latest reading of each official station that the World Air Quality Index project lists inside the city's box: the index (US EPA scale), " +
        "its category, the index per pollutant (indices, not concentrations) and when the station measured. No history: WAQI's terms allow none. " +
        "Every display must name WAQI and the agencies in `attributions` and say that the data are not fully verified. " +
        "`available: false` with `reason`: off (no WAQI token on this server), no_station (no official station in the box) or unreachable (WAQI did not answer and nothing recent is cached). " +
        "The server refreshes a city at most once per 30 minutes; the token and no visitor's location ever reach WAQI.",
      tags: ["Air quality"],
      auth: "public",
      request: { params: cityParams },
      responses: { 200: { description: "Air quality in the city", schema: envelope(airQualitySchema) }, ...problems(400, 404) },
      handler: async ({ params, res }) => {
        const data = await deps.airQuality.forCity(params.citySlug);
        res.setHeader("Cache-Control", "public, max-age=300");
        return { body: { data } };
      },
    }),
  ];
}
