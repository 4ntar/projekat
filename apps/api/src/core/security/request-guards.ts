// CSRF defence in depth (docs/SECURITY.md §4): Origin / Fetch-Metadata check on every unsafe
// request, plus the per-session synchronizer token for authenticated ones. SameSite=Lax cookies
// are the third layer.
import type { RequestHandler } from "express";
import { safeEqual } from "../auth/crypto.ts";
import { forbidden } from "../errors/app-error.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * This computer or the local network: loopback, `*.localhost` and private IPv4 hosts (10/8, 172.16/12,
 * 192.168/16) over http(s). In development the app is also opened as `127.0.0.1` or through Vite's
 * "Network" address (a phone on the same Wi-Fi); a public website never has such an origin.
 */
export function isLocalNetworkOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".localhost") || host === "[::1]") return true;
  const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ip) return false;
  const a = Number(ip[1]);
  const b = Number(ip[2]);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/**
 * Unsafe requests must come from the app itself: `Origin` equal to APP_ORIGIN or, without an Origin,
 * `Sec-Fetch-Site: same-origin`. `allowLocalNetwork` (development only) also accepts this computer and
 * the local network as the origin (owner's report 2026-12-06: sign-in from `127.0.0.1` and a phone was refused).
 */
export function originGuard(appOrigin: string, { allowLocalNetwork = false }: { allowLocalNetwork?: boolean } = {}): RequestHandler {
  const refused = () =>
    forbidden(`Zahtjev nije poslan sa adrese aplikacije (${appOrigin}). Otvori MojGrad.ba preko te adrese i pokušaj ponovo.`, "ORIGIN_NOT_ALLOWED");
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get("origin");
    if (origin) {
      if (origin === appOrigin || (allowLocalNetwork && isLocalNetworkOrigin(origin))) return next();
      throw refused();
    }
    if (req.get("sec-fetch-site") === "same-origin") return next();
    throw refused();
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
