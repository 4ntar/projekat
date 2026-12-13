import { randomUUID } from "node:crypto";
import { bosnianErrorMap, DEFAULT_MAP_TILE_URL, tileImageSource } from "@mojgrad/shared";
import { z } from "zod";
import express, { Router } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import type { AppConfig } from "./config/env.ts";
import { createAuthGuard } from "./core/auth/guard.ts";
import { sessionMiddleware } from "./core/auth/session.ts";
import type { Db } from "./core/db/database.ts";
import { errorHandler, notFoundHandler } from "./core/errors/error-handler.ts";
import { type AnyRoute, mountRoutes } from "./core/http/define-route.ts";
import { createWebAppHandler } from "./core/http/web-app.ts";
import { type Logger, scrubUrl } from "./core/logging/logger.ts";
import { buildOpenApiDocument } from "./core/openapi/document.ts";
import type { Mailer } from "./core/mail/mailer.ts";
import type { RateLimits } from "./core/security/rate-limit.ts";
import { csrfGuard, originGuard } from "./core/security/request-guards.ts";
import type { MediaStorage } from "./core/storage/storage.ts";
import type { Clock } from "./core/time/clock.ts";
import { resolveAppDeps } from "./app-deps.ts";
import type { AirQualityService } from "./modules/air-quality/air-quality.service.ts";
import type { Geocoder } from "./modules/geocoding/geocoder.ts";
import type { PushService } from "./modules/push/push.service.ts";
import { healthRouter } from "./modules/health/health.router.ts";
import { buildRoutes } from "./routes.ts";

export interface AppDeps {
  config: AppConfig;
  logger: Logger;
  db: Db;
  clock: Clock;
  mailer: Mailer;
  rateLimits: RateLimits;
  /** Media storage. Defaults to the driver selected by STORAGE_DRIVER. */
  storage?: MediaStorage;
  /** Geocoding provider. Defaults to GEOCODER_PROVIDER; tests inject a fake (never the real Nominatim). */
  geocoder?: Geocoder;
  /** City air quality (WAQI). One per process, shared by the routes and the job; defaults to WAQI_TOKEN. */
  airQuality?: AirQualityService;
  /** Web Push (ADR 028). One per process: the routes, the outbox loop and the jobs share it; on while VAPID keys are set. */
  push?: PushService;
}

// Validation messages in Bosnian for every zod schema (API Problem field errors).
z.config({ customError: bosnianErrorMap });

const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export function createApp(input: AppDeps, routesOverride?: AnyRoute[]) {
  const deps = resolveAppDeps(input);
  const routes = routesOverride ?? buildRoutes(deps);
  const { config, logger } = deps;
  const mediaPath = config.MEDIA_PUBLIC_PATH.replace(/\/+$/, "");
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);

  // Request id first, so every log line and Problem body can carry it.
  app.use((req, res, next) => {
    const inbound = req.get("x-request-id");
    res.locals.requestId =
      config.TRUST_PROXY > 0 && inbound && REQUEST_ID_PATTERN.test(inbound) ? inbound : randomUUID();
    res.locals.actor = null;
    res.setHeader("X-Request-Id", res.locals.requestId);
    next();
  });

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => res.locals.requestId,
      customProps: (_req, res) => ({ userId: res.locals.actor?.userId }),
      serializers: {
        req: (req: { method: string; url: string }) => ({ method: req.method, url: scrubUrl(req.url) }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
      autoLogging: { ignore: (req) => (req.url ?? "").startsWith("/api/health") || (req.url ?? "").startsWith(`${mediaPath}/`) },
    }),
  );

  // API and media headers. The web app (when served from here) gets its own set (docs/SECURITY.md §9).
  app.use(
    ["/api", mediaPath],
    helmet({
      // Exactly the documented policy: without useDefaults: false, helmet merges in its page defaults.
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: "same-origin" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );

  // Uploaded media: immutable variant files, outside /api (docs/API_DESIGN.md §5.9).
  app.use(mediaPath, deps.storage.staticHandler());

  app.use(express.json({ limit: "100kb" }));

  app.use("/api", healthRouter(deps.db));

  // CSRF defence in depth (SECURITY.md §4), then the session, then per-IP throttling.
  app.use("/api", originGuard(config.APP_ORIGIN, { allowLocalNetwork: config.NODE_ENV === "development" }));
  app.use("/api", sessionMiddleware({ db: deps.db, config, clock: deps.clock, logger }));
  app.use("/api", csrfGuard);
  app.use("/api/v1", deps.rateLimits.global);

  const v1 = Router();
  mountRoutes(v1, routes, {
    authGuard: createAuthGuard({ mailEnabled: config.mailEnabled }),
    validateResponses: config.isProduction ? "off" : config.isTest ? "throw" : "warn",
    onResponseMismatch: (route, status, error) =>
      logger.warn({ route: `${route.method.toUpperCase()} ${route.path}`, status, issues: error.issues }, "response does not match schema"),
  });
  app.use("/api/v1", v1);

  if (config.OPENAPI_DOCS_ENABLED) {
    const document = buildOpenApiDocument(routes, { cookieName: config.sessionCookieName });
    app.get("/api/v1/openapi.json", (_req, res) => res.json(document));
    app.use(
      "/api/docs",
      helmet.contentSecurityPolicy({
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          scriptSrc: ["'self'"],
        },
      }),
      swaggerUi.serve,
      swaggerUi.setup(document, { customSiteTitle: "MojGrad.ba API" }),
    );
  }

  app.use("/api", notFoundHandler);
  // The built web app on the same origin (the Docker image; development uses Vite's dev server).
  if (config.WEB_DIST_DIR) {
    app.use(
      createWebAppHandler({
        distDir: config.WEB_DIST_DIR,
        https: config.APP_ORIGIN.startsWith("https://"),
        imageSources: [tileImageSource(config.VITE_MAP_TILE_URL ?? DEFAULT_MAP_TILE_URL)],
        reservedPrefixes: ["/api", mediaPath],
      }),
    );
  }
  app.use(errorHandler(logger));
  return app;
}
