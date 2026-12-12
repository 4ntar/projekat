import { LIMITS, uploadedImageSchema, uploadedInitiativeImageSchema, uploadQuerySchema } from "@mojgrad/shared";
import type { RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { AppError, badRequest, forbidden, tooManyRequests } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { zodFieldErrors } from "../../core/http/problem.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createMediaService } from "./media.service.ts";

const MAX_CONCURRENT_UPLOADS = 3;
/** PROGRESS photos are for staff; RESOLUTION photos also for field workers, who attach them to their tasks (ADR 026). */
const mayUploadKind = (kind: string, actor: { memberships: unknown[]; workerMemberships: unknown[] } | null | undefined): boolean =>
  kind === "PROGRESS" ? !!actor?.memberships.length : kind === "RESOLUTION" ? !!actor && (actor.memberships.length > 0 || actor.workerMemberships.length > 0) : true;

/** Runs before the body is read, so refused requests never buffer a 10 MB file. */
const preflight: RequestHandler = (req, res, next) => {
  const query = uploadQuerySchema.safeParse(req.query);
  if (!query.success) throw badRequest("VALIDATION_FAILED", "Neki podaci nisu ispravni.", zodFieldErrors(query.error, "query"));
  if (!mayUploadKind(query.data.kind, res.locals.actor)) {
    throw forbidden("Ovu vrstu fotografije mogu dodati samo službenici i terenski radnici institucija.");
  }
  if (!req.is("multipart/form-data")) {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Fotografiju pošalji kao multipart/form-data (polje „file“).");
  }
  next();
};

/** Initiative photos have no kind; only the multipart check runs before the body is read. */
const multipartOnly: RequestHandler = (req, _res, next) => {
  if (!req.is("multipart/form-data")) {
    throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Fotografiju pošalji kao multipart/form-data (polje „file“).");
  }
  next();
};

/** At most N uploads in flight per user (docs/SECURITY.md §7). */
function concurrencyLimit(max: number): RequestHandler {
  const inFlight = new Map<string, number>();
  return (_req, res, next) => {
    const userId = res.locals.actor?.userId;
    if (!userId) return next();
    const current = inFlight.get(userId) ?? 0;
    if (current >= max) throw tooManyRequests("RATE_LIMITED", 2, "Previše istovremenih slanja. Sačekaj da se završe.");
    inFlight.set(userId, current + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const left = (inFlight.get(userId) ?? 1) - 1;
      if (left > 0) inFlight.set(userId, left);
      else inFlight.delete(userId);
    };
    res.once("finish", release);
    res.once("close", release);
    next();
  };
}

const uploadBodySchema = z
  .strictObject({ file: z.any().optional().meta({ type: "string", format: "binary", description: "JPEG, PNG, WebP or AVIF, at most 10 MB" }) })
  .meta({ id: "ImageUploadForm" });

export function mediaRoutes(deps: ResolvedAppDeps) {
  const media = createMediaService(deps);
  const multipart = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.uploadMaxBytes, files: 1, fields: 5, parts: 6 },
  });

  return [
    defineRoute({
      method: "post",
      path: "/uploads/images",
      summary: "Upload one photo (multipart field `file`). The image stays PENDING until attached.",
      description:
        "JPEG/PNG/WebP/AVIF, at most 10 MB and 40 MP, at least 200 px per side. The real format is sniffed; metadata (EXIF/GPS) " +
        "is stripped and WebP variants (400/800/1600 px, never upscaled) are stored. PROGRESS photos are for staff; RESOLUTION photos for staff and field workers.",
      tags: ["Media"],
      auth: "user",
      middlewares: [
        deps.rateLimits.middleware("upload", (req) => req.res?.locals.actor?.userId),
        preflight,
        concurrencyLimit(MAX_CONCURRENT_UPLOADS),
        multipart.single("file"),
      ],
      request: { query: uploadQuerySchema, body: uploadBodySchema, bodyContentType: "multipart/form-data" },
      responses: {
        201: { description: "Stored as PENDING", schema: envelope(uploadedImageSchema) },
        ...problems(400, 401, 403, 413, 415, 422, 429),
      },
      handler: async ({ req, res, actor, query }) => {
        res.setHeader("Cache-Control", "private, no-store");
        if (!req.file) {
          throw badRequest("VALIDATION_FAILED", "Odaberi fotografiju.", [{ path: "file", code: "required", message: "Odaberi fotografiju." }]);
        }
        const data = await media.upload({ uploaderId: actor!.userId, kind: query.kind, file: req.file.buffer, mimeType: req.file.mimetype });
        return { status: 201, body: { data } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/initiatives/images",
      summary: "Upload one initiative photo (multipart field `file`). The image stays PENDING until an initiative claims it.",
      description: "Same checks and processing as POST /uploads/images (format sniffing, EXIF/GPS stripped, WebP variants). Verified e-mail required.",
      tags: ["Media", "Initiatives"],
      auth: "verified",
      middlewares: [
        deps.rateLimits.middleware("upload", (req) => req.res?.locals.actor?.userId),
        multipartOnly,
        concurrencyLimit(MAX_CONCURRENT_UPLOADS),
        multipart.single("file"),
      ],
      request: { body: uploadBodySchema, bodyContentType: "multipart/form-data" },
      responses: {
        201: { description: "Stored as PENDING", schema: envelope(uploadedInitiativeImageSchema) },
        ...problems(400, 401, 403, 413, 415, 422, 429),
      },
      handler: async ({ req, res, actor }) => {
        res.setHeader("Cache-Control", "private, no-store");
        if (!req.file) {
          throw badRequest("VALIDATION_FAILED", "Odaberi fotografiju.", [{ path: "file", code: "required", message: "Odaberi fotografiju." }]);
        }
        const data = await media.uploadInitiativeImage({ uploaderId: actor!.userId, file: req.file.buffer, mimeType: req.file.mimetype });
        return { status: 201, body: { data } };
      },
    }),
  ];
}
