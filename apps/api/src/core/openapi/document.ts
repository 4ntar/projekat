import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import type { z } from "zod";
import type { AnyRoute } from "../http/define-route.ts";

/** Builds the OpenAPI 3.1 document from the same route specs that wire Express. */
export function buildOpenApiDocument(routes: readonly AnyRoute[], options: { cookieName: string }) {
  const registry = new OpenAPIRegistry();
  registry.registerComponent("securitySchemes", "sessionCookie", {
    type: "apiKey",
    in: "cookie",
    name: options.cookieName,
    description: "HttpOnly session cookie. State-changing requests also need the X-CSRF-Token header.",
  });

  for (const route of routes) {
    const bodySchema = route.request?.body;
    registry.registerPath({
      method: route.method,
      path: route.path,
      summary: route.summary,
      ...(route.description ? { description: route.description } : {}),
      tags: route.tags,
      security: route.auth === "public" ? [] : [{ sessionCookie: [] }],
      request: {
        ...(route.request?.params ? { params: route.request.params as z.ZodObject } : {}),
        ...(route.request?.query ? { query: route.request.query as z.ZodObject } : {}),
        ...(bodySchema
          ? {
              body: {
                content: { [route.request?.bodyContentType ?? "application/json"]: { schema: bodySchema } },
              },
            }
          : {}),
      },
      responses: Object.fromEntries(
        Object.entries(route.responses).map(([status, spec]) => {
          const contentType = spec.contentType ?? (Number(status) >= 400 ? "application/problem+json" : "application/json");
          return [
            status,
            {
              description: spec.description,
              ...(spec.schema ? { content: { [contentType]: { schema: spec.schema } } } : {}),
            },
          ];
        }),
      ),
    });
  }

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "MojGrad.ba API",
      version: "1.0.0",
      description:
        "REST API of the MojGrad.ba civic platform. Errors use RFC 9457 Problem Details. See docs/API_DESIGN.md.",
    },
    servers: [{ url: "/api/v1" }],
  });
}
