import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { defineRoute } from "../../core/http/define-route.ts";

const MetaResponse = z
  .strictObject({
    data: z.strictObject({
      apiVersion: z.literal("1"),
      demoMode: z.boolean().meta({ description: "Demo deployment: content is simulated and labelled." }),
      mailEnabled: z.boolean().meta({ description: "E-mail verification and password reset are available." }),
      googleSignIn: z.boolean().meta({ description: "\"Nastavi s Google-om\" is available (Google client configured)." }),
      airQuality: z.boolean().meta({ description: "City air quality (WAQI) is on: a token is configured." }),
    }),
  })
  .meta({ id: "MetaResponse" });

export function metaRoutes(deps: AppDeps) {
  return [
    defineRoute({
      method: "get",
      path: "/meta",
      summary: "Platform metadata used by the web app at startup",
      tags: ["Meta"],
      auth: "public",
      responses: { 200: { description: "Platform metadata", schema: MetaResponse } },
      handler: async ({ res }) => {
        res.setHeader("Cache-Control", "public, max-age=300");
        return {
          body: {
            data: { apiVersion: "1" as const, demoMode: deps.config.DEMO_MODE, mailEnabled: deps.config.mailEnabled, googleSignIn: deps.config.googleEnabled, airQuality: deps.config.airQualityEnabled },
          },
        };
      },
    }),
  ];
}
