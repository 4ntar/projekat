import type { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";
import { Prisma } from "../../generated/prisma/client.ts";
import type { Logger } from "../logging/logger.ts";
import { sendProblem } from "../http/problem.ts";
import { AppError } from "./app-error.ts";

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendProblem(res, { status: 404, code: "NOT_FOUND", detail: "Ruta ne postoji." });
};

interface BodyParserError extends Error {
  type?: string;
  status?: number;
}

/**
 * Central error handler. Expected errors become Problem Details. Everything else is
 * logged with the request id and answered with a generic 500 (no internals, ever).
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err instanceof AppError) {
      sendProblem(res, {
        status: err.status,
        code: err.code,
        detail: err.detail,
        errors: err.fieldErrors,
        meta: err.meta,
        headers: err.headers,
      });
      return;
    }

    const bp = err as BodyParserError;
    if (bp?.type === "entity.too.large") {
      sendProblem(res, { status: 413, code: "PAYLOAD_TOO_LARGE", detail: "Zahtjev je prevelik." });
      return;
    }
    if (bp?.type === "entity.parse.failed" || bp?.type === "encoding.unsupported") {
      sendProblem(res, { status: 400, code: "MALFORMED_REQUEST", detail: "Tijelo zahtjeva nije ispravan JSON." });
      return;
    }

    if (err instanceof MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        sendProblem(res, { status: 413, code: "IMAGE_TOO_LARGE", detail: "Fotografija je veća od 10 MB." });
        return;
      }
      sendProblem(res, { status: 400, code: "MALFORMED_REQUEST", detail: "Neispravan upload." });
      return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2002") {
        sendProblem(res, { status: 409, code: "CONFLICT", detail: "Zapis već postoji." });
        return;
      }
      if (err.code === "P2025") {
        sendProblem(res, { status: 404, code: "NOT_FOUND", detail: "Traženi sadržaj nije pronađen." });
        return;
      }
    }

    logger.error({ err, requestId: res.locals.requestId, method: req.method, path: req.path }, "unhandled error");
    sendProblem(res, {
      status: 500,
      code: "INTERNAL_ERROR",
      detail: "Došlo je do neočekivane greške. Pokušaj ponovo.",
    });
  };
}
