// Typed fetch wrapper: same-origin cookies, CSRF header on mutations, Problem Details errors
// (docs/API_DESIGN.md §2–3). The CSRF token lives in memory only (docs/SECURITY.md §4).
import type { ErrorCode, ProblemDetails, ProblemFieldError } from "@mojgrad/shared";

export type ClientErrorCode = ErrorCode | "NETWORK_ERROR" | "UNKNOWN";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly detail: string | undefined;
  readonly fieldErrors: ProblemFieldError[];
  readonly requestId: string | undefined;
  readonly meta: Record<string, unknown> | undefined;

  constructor(status: number, code: ClientErrorCode, problem?: Partial<ProblemDetails>) {
    super(problem?.detail ?? code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = problem?.detail;
    this.fieldErrors = problem?.errors ?? [];
    this.requestId = problem?.requestId;
    this.meta = problem?.meta;
  }
}

let csrfToken: string | null = null;
export const setCsrfToken = (token: string | null) => {
  csrfToken = token;
};
export const getCsrfToken = (): string | null => csrfToken;

type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[];

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(`/api/v1${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length) url.searchParams.set(key, value.join(","));
    } else url.searchParams.set(key, String(value));
  }
  return url.pathname + url.search;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) body = options.body;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers["Content-Type"] = "application/json";
  }
  if (method !== "GET" && csrfToken) headers["X-CSRF-Token"] = csrfToken;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body,
      credentials: "same-origin",
      signal: options.signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR");
  }

  if (res.status === 204) return undefined as T;
  const isJson = (res.headers.get("content-type") ?? "").includes("json");
  const payload = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    const problem = (payload ?? {}) as Partial<ProblemDetails>;
    throw new ApiError(res.status, problem.code ?? "UNKNOWN", problem);
  }
  return payload as T;
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
