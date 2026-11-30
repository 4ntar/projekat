import { geocodeResultSchema, geocodeReverseQuerySchema, geocodeSearchQuerySchema, reverseGeocodeSchema } from "@mojgrad/shared";
import type { Request } from "express";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { notFound, unprocessable } from "../../core/errors/app-error.ts";
import { inBbox } from "../../core/geo/geo.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { suggestAdminUnit } from "../admin-units/admin-units.service.ts";
import { findActiveCity } from "../cities/city-lookup.ts";
import { OSM_ATTRIBUTION } from "./geocoder.ts";

const TAGS = ["Geocoding"];

/** Per signed-in user, otherwise per client IP (docs/SECURITY.md §8). */
const geocodeKey = (req: Request) => {
  const userId = req.res?.locals.actor?.userId;
  return userId ? `u:${userId}` : `ip:${req.ip ?? "unknown"}`;
};

export function geocodingRoutes(deps: ResolvedAppDeps) {
  const { db, geocoder } = deps;
  const limit = deps.rateLimits.middleware("geocode", geocodeKey);

  async function city(slug: string) {
    const found = await findActiveCity(db, slug);
    if (!found) throw notFound("Grad nije pronađen.");
    return found;
  }

  return [
    defineRoute({
      method: "get",
      path: "/geocode/search",
      summary: "Address search inside a city (submit only, never autocomplete)",
      description: "Results are restricted to the city's bounding box. 503 GEOCODER_UNAVAILABLE when no provider is configured.",
      tags: TAGS,
      auth: "public",
      middlewares: [limit],
      request: { query: geocodeSearchQuerySchema },
      responses: { 200: { description: "Matches (at most 5)", schema: envelope(z.array(geocodeResultSchema)) }, ...problems(400, 404, 429, 503) },
      handler: async ({ query, res }) => {
        const c = await city(query.city);
        const hits = await geocoder.search(query.q, { cityId: c.id, bbox: c.bbox });
        res.setHeader("Cache-Control", "private, max-age=300");
        const attribution = geocoder.attribution ?? OSM_ATTRIBUTION;
        return { body: { data: hits.map((h) => ({ label: h.label, lat: h.lat, lng: h.lng, attribution })) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/geocode/reverse",
      summary: "Address text and administrative unit suggestion for a chosen point",
      description:
        "The administrative unit is suggested locally (nearest unit centre within 1.5 km). Without a geocoding provider " +
        "`addressText` and `attribution` are null, but the unit is still suggested.",
      tags: TAGS,
      auth: "public",
      middlewares: [limit],
      request: { query: geocodeReverseQuerySchema },
      responses: { 200: { description: "Suggestion", schema: envelope(reverseGeocodeSchema) }, ...problems(400, 404, 422, 429, 503) },
      handler: async ({ query, res }) => {
        const c = await city(query.city);
        const point = { lat: query.lat, lng: query.lng };
        if (!inBbox(point, c.bbox)) {
          throw unprocessable("LOCATION_OUT_OF_COVERAGE", "Lokacija je izvan područja odabranog grada.");
        }
        const [unit, addressText] = await Promise.all([
          suggestAdminUnit(db, c.id, point),
          geocoder.enabled ? geocoder.reverse(point, { cityId: c.id }) : Promise.resolve(null),
        ]);
        res.setHeader("Cache-Control", "private, max-age=300");
        return {
          body: {
            data: {
              addressText,
              adminUnit: unit ? { id: unit.id, name: unit.name } : null,
              attribution: addressText ? geocoder.attribution : null,
            },
          },
        };
      },
    }),
  ];
}
