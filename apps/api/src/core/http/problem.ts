import type { ErrorCode, ProblemDetails, ProblemFieldError } from "@mojgrad/shared";
import type { Response } from "express";
import type { ZodError } from "zod";

const TITLES: Partial<Record<number, string>> = {
  400: "Neispravan zahtjev",
  401: "Potrebna je prijava",
  403: "Pristup nije dozvoljen",
  404: "Nije pronađeno",
  409: "Sukob sa trenutnim stanjem",
  413: "Sadržaj je prevelik",
  415: "Format nije podržan",
  422: "Zahtjev se ne može obraditi",
  429: "Previše zahtjeva",
  500: "Greška na serveru",
  503: "Usluga trenutno nije dostupna",
};

export function problemType(code: ErrorCode): string {
  return `https://mojgrad.ba/problems/${code.toLowerCase().replaceAll("_", "-")}`;
}

export function sendProblem(
  res: Response,
  input: {
    status: number;
    code: ErrorCode;
    detail?: string | undefined;
    errors?: ProblemFieldError[] | undefined;
    meta?: Record<string, unknown> | undefined;
    headers?: Record<string, string> | undefined;
  },
): void {
  const body: ProblemDetails = {
    type: problemType(input.code),
    title: TITLES[input.status] ?? "Greška",
    status: input.status,
    code: input.code,
    requestId: res.locals.requestId,
    ...(input.detail ? { detail: input.detail } : {}),
    ...(input.errors?.length ? { errors: input.errors } : {}),
    ...(input.meta ? { meta: input.meta } : {}),
  };
  if (input.headers) for (const [k, v] of Object.entries(input.headers)) res.setHeader(k, v);
  res.status(input.status).type("application/problem+json").send(JSON.stringify(body));
}

/** Maps zod issues to field errors. `prefix` distinguishes query/params from body fields. */
export function zodFieldErrors(error: ZodError, prefix?: string): ProblemFieldError[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    return {
      path: prefix ? (path ? `${prefix}.${path}` : prefix) : path,
      code: issue.code,
      message: issue.message,
    };
  });
}
