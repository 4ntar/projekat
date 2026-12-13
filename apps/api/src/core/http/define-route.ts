// One declaration per endpoint drives Express wiring, validation, auth and OpenAPI
// (docs/API_DESIGN.md §9). Routes are plain data, so tests can enumerate them.
import type { Request, RequestHandler, Response, Router } from "express";
import type { z } from "zod";
import type { Actor } from "../auth/actor.ts";
import { badRequest } from "../errors/app-error.ts";
import { zodFieldErrors } from "./problem.ts";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";
export type AuthRequirement = "public" | "user" | "verified" | "staff" | "worker" | "overview" | "moderator" | "superAdmin";

type Schema = z.ZodType | undefined;
type Out<S extends Schema> = S extends z.ZodType ? z.output<S> : undefined;

export interface ResponseSpec {
  description: string;
  schema?: z.ZodType;
  contentType?: string;
}

export interface HandlerContext<P, Q, B> {
  req: Request;
  res: Response;
  params: P;
  query: Q;
  body: B;
  actor: Actor | null;
  requestId: string;
}

export interface HandlerResult {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface RouteSpec<PS extends Schema = Schema, QS extends Schema = Schema, BS extends Schema = Schema> {
  method: HttpMethod;
  /** OpenAPI-style path relative to /api/v1, e.g. "/reports/{reportId}". */
  path: string;
  summary: string;
  description?: string;
  tags: string[];
  auth: AuthRequirement;
  /**
   * Answers an account that must still choose its own password (ADR 030). Only the first-password step sets it;
   * the session and sign-out are public routes, which the guard never stops.
   */
  beforeFirstPassword?: true;
  /** Extra middlewares run after auth and before validation (rate limiters, multer). */
  middlewares?: RequestHandler[];
  request?: {
    params?: PS;
    query?: QS;
    body?: BS;
    bodyContentType?: "application/json" | "multipart/form-data";
  };
  responses: Record<number, ResponseSpec>;
  handler: (ctx: HandlerContext<Out<PS>, Out<QS>, Out<BS>>) => Promise<HandlerResult | void>;
}

// Erased form used for registries; individual routes keep their precise types.
export type AnyRoute = RouteSpec<z.ZodType | undefined, z.ZodType | undefined, z.ZodType | undefined>;

export function defineRoute<PS extends Schema = undefined, QS extends Schema = undefined, BS extends Schema = undefined>(
  spec: RouteSpec<PS, QS, BS>,
): AnyRoute {
  return spec as unknown as AnyRoute;
}

export const toExpressPath = (path: string): string => path.replace(/\{(\w+)\}/g, ":$1");

function parsePart<S extends Schema>(schema: S, value: unknown, prefix: string | undefined): Out<S> {
  if (!schema) return undefined as Out<S>;
  const result = schema.safeParse(value);
  if (!result.success) {
    throw badRequest("VALIDATION_FAILED", "Neki podaci nisu ispravni.", zodFieldErrors(result.error, prefix));
  }
  return result.data as Out<S>;
}

export interface MountOptions {
  authGuard: (requirement: AuthRequirement, options?: { beforeFirstPassword?: boolean }) => RequestHandler;
  /** In development/test, response bodies are checked against the declared schema. */
  validateResponses?: "off" | "warn" | "throw";
  onResponseMismatch?: (route: AnyRoute, status: number, error: z.ZodError) => void;
}

export function mountRoutes(router: Router, routes: readonly AnyRoute[], options: MountOptions): void {
  for (const route of routes) {
    const handler: RequestHandler = async (req, res) => {
      const params = parsePart(route.request?.params, req.params, "params");
      const query = parsePart(route.request?.query, req.query, "query");
      const body = parsePart(route.request?.body, req.body ?? {}, undefined);
      const result = (await route.handler({
        req,
        res,
        params,
        query,
        body,
        actor: res.locals.actor ?? null,
        requestId: res.locals.requestId,
      })) as HandlerResult | void;

      if (res.headersSent) return; // handler streamed/sent a custom response (CSV, files)
      const status = result?.status ?? (result?.body === undefined ? 204 : 200);
      if (result?.headers) for (const [k, v] of Object.entries(result.headers)) res.setHeader(k, v);

      if (result?.body !== undefined && options.validateResponses && options.validateResponses !== "off") {
        const spec = route.responses[status];
        if (spec?.schema) {
          const check = spec.schema.safeParse(result.body);
          if (!check.success) {
            options.onResponseMismatch?.(route, status, check.error);
            if (options.validateResponses === "throw") throw check.error;
          }
        }
      }

      if (status === 204 || result?.body === undefined) {
        res.status(status).end();
        return;
      }
      res.status(status).json(result.body);
    };

    router[route.method](
      toExpressPath(route.path),
      options.authGuard(route.auth, { beforeFirstPassword: route.beforeFirstPassword === true }),
      ...(route.middlewares ?? []),
      handler,
    );
  }
}
