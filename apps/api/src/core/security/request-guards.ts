// CSRF defence in depth (docs/SECURITY.md §4): Origin / Fetch-Metadata check on every unsafe
// request, plus the per-session synchronizer token for authenticated ones. SameSite=Lax cookies
// are the third layer.
import type { RequestHandler } from "express";
import { safeEqual } from "../auth/crypto.ts";
import { forbidden } from "../errors/app-error.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function originGuard(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get("origin");
    if (origin) {
      if (origin === appOrigin) return next();
      throw forbidden("Zahtjev nije poslan sa MojGrad.ba.", "ORIGIN_NOT_ALLOWED");
    }
    if (req.get("sec-fetch-site") === "same-origin") return next();
    throw forbidden("Zahtjev nije poslan sa MojGrad.ba.", "ORIGIN_NOT_ALLOWED");
  };
}

export const csrfGuard: RequestHandler = (req, res, next) => {
  if (SAFE_METHODS.has(req.method) || !res.locals.actor) return next();
  const header = req.get("x-csrf-token");
  const expected = res.locals.csrfToken;
  if (!header || !expected || !safeEqual(header, expected)) {
    throw forbidden("Sigurnosni token nije ispravan. Osvježi stranicu i pokušaj ponovo.", "CSRF_INVALID");
  }
  next();
};
