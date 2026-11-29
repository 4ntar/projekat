import type { ErrorCode, ProblemFieldError } from "@mojgrad/shared";

/**
 * Base class for expected errors. Rendered as RFC 9457 Problem Details by the error handler.
 * `detail` must be safe to show to end users (Bosnian), never internal information.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly detail: string | undefined;
  readonly fieldErrors: ProblemFieldError[] | undefined;
  readonly meta: Record<string, unknown> | undefined;
  readonly headers: Record<string, string> | undefined;

  constructor(
    status: number,
    code: ErrorCode,
    detail?: string,
    options: {
      fieldErrors?: ProblemFieldError[];
      meta?: Record<string, unknown>;
      headers?: Record<string, string>;
      cause?: unknown;
    } = {},
  ) {
    super(detail ?? code, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.fieldErrors = options.fieldErrors;
    this.meta = options.meta;
    this.headers = options.headers;
  }
}

export const badRequest = (code: ErrorCode, detail?: string, fieldErrors?: ProblemFieldError[]) =>
  new AppError(400, code, detail, fieldErrors ? { fieldErrors } : {});
export const unauthenticated = (detail = "Potrebna je prijava.", code: ErrorCode = "UNAUTHENTICATED") =>
  new AppError(401, code, detail);
export const forbidden = (detail = "Nemaš dozvolu za ovu radnju.", code: ErrorCode = "FORBIDDEN") =>
  new AppError(403, code, detail);
export const notFound = (detail = "Traženi sadržaj nije pronađen.") => new AppError(404, "NOT_FOUND", detail);
export const conflict = (code: ErrorCode, detail: string, meta?: Record<string, unknown>) =>
  new AppError(409, code, detail, meta ? { meta } : {});
export const unprocessable = (code: ErrorCode, detail: string, fieldErrors?: ProblemFieldError[]) =>
  new AppError(422, code, detail, fieldErrors ? { fieldErrors } : {});
export const tooManyRequests = (code: ErrorCode, retryAfterSeconds: number, detail?: string) =>
  new AppError(429, code, detail ?? "Previše zahtjeva. Pokušaj ponovo malo kasnije.", {
    headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
    meta: { retryAfterSeconds: Math.max(1, Math.ceil(retryAfterSeconds)) },
  });
export const serviceUnavailable = (code: ErrorCode, detail: string) => new AppError(503, code, detail);
