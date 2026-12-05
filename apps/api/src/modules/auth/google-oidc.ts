// Google sign-in, OpenID Connect authorization-code flow with PKCE (docs/SECURITY.md §3.7).
// No extra library: the ID token arrives straight from Google's token endpoint over TLS, so per
// OIDC Core 3.1.3.7 (step 6) the TLS server check stands in for the signature; iss, aud, exp, nonce,
// sub and email_verified are checked here. Only the subject and the e-mail are kept.
import { createHash } from "node:crypto";
import { LIMITS, normalizeForSearch, RESERVED_DISPLAY_NAME_TERMS } from "@mojgrad/shared";
import type { AppConfig } from "../../config/env.ts";
import { randomToken } from "../../core/auth/crypto.ts";

export const GOOGLE_CALLBACK_PATH = "/api/v1/auth/google/callback";
export const redirectUri = (config: AppConfig) => `${config.APP_ORIGIN}${GOOGLE_CALLBACK_PATH}`;

export interface GoogleProfile {
  subject: string;
  email: string;
  name: string | null;
  givenName: string | null;
  familyName: string | null;
}

/** The handshake kept in a short-lived httpOnly cookie: random values, compared with what Google returns. */
export interface OAuthTransaction {
  state: string;
  verifier: string;
  nonce: string;
  next: string | null;
}

export class GoogleSignInError extends Error {
  /** `detail`: an HTTP status or network error code, for the log (never tokens or secrets). */
  constructor(
    readonly reason: "state" | "exchange" | "token" | "email_unverified",
    readonly detail?: string,
  ) {
    super(`Google sign-in failed: ${reason}`);
  }
}

/** Only same-site paths (no "//host", no backslashes) may be returned to after sign-in. */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || next.length > 300 || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}

export function newTransaction(next: string | null): OAuthTransaction {
  return { state: randomToken(16), verifier: randomToken(32), nonce: randomToken(16), next };
}

export const encodeTransaction = (t: OAuthTransaction) => [t.state, t.verifier, t.nonce, t.next ? Buffer.from(t.next).toString("base64url") : ""].join(".");

export function decodeTransaction(raw: string | undefined): OAuthTransaction | null {
  const [state, verifier, nonce, next] = (raw ?? "").split(".");
  if (!state || !verifier || !nonce || next === undefined) return null;
  return { state, verifier, nonce, next: next ? safeNext(Buffer.from(next, "base64url").toString("utf8")) : null };
}

export function authorizationUrl(config: AppConfig, t: OAuthTransaction): string {
  const url = new URL(config.GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri(config),
    response_type: "code",
    scope: "openid email profile",
    state: t.state,
    nonce: t.nonce,
    code_challenge: createHash("sha256").update(t.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Trades the code for the ID token (10 s timeout). */
export async function exchangeCode(config: AppConfig, code: string, verifier: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(config.GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        code,
        client_id: config.GOOGLE_CLIENT_ID ?? "",
        client_secret: config.GOOGLE_CLIENT_SECRET ?? "",
        redirect_uri: redirectUri(config),
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    const e = err as { name?: string; message?: string; cause?: { code?: string; name?: string; message?: string } };
    throw new GoogleSignInError("exchange", e.cause?.code ?? e.cause?.message ?? `${e.name}: ${e.message}`);
  }
  if (!res.ok) throw new GoogleSignInError("exchange", `HTTP ${res.status}`);
  const body = (await res.json().catch(() => null)) as { id_token?: unknown } | null;
  if (typeof body?.id_token !== "string") throw new GoogleSignInError("token");
  return body.id_token;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function profileFromIdToken(config: AppConfig, idToken: string, nonce: string, now: Date): GoogleProfile {
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new GoogleSignInError("token");
  }
  const issuers = new Set([config.GOOGLE_ISSUER, "https://accounts.google.com", "accounts.google.com"]);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !issuers.has(String(claims.iss)) ||
    !audiences.includes(config.GOOGLE_CLIENT_ID) ||
    typeof claims.exp !== "number" ||
    claims.exp * 1000 <= now.getTime() ||
    claims.nonce !== nonce ||
    !text(claims.sub)
  ) {
    throw new GoogleSignInError("token");
  }
  const email = text(claims.email)?.toLowerCase();
  if (!email || !(claims.email_verified === true || claims.email_verified === "true")) throw new GoogleSignInError("email_unverified");
  return { subject: text(claims.sub)!, email, name: text(claims.name), givenName: text(claims.given_name), familyName: text(claims.family_name) };
}

const capitalize = (w: string) => w.charAt(0).toLocaleUpperCase("bs") + w.slice(1);

/**
 * The nickname the new user is offered to confirm or edit (owner's choice, 2026-12-05): first name and the
 * initial of the surname ("Amra K."), else the same built from the e-mail ("amra.kurtovic" → "Amra K.").
 * Always valid for the display-name rules; a reserved word falls back to the first name or "Komšija".
 */
export function suggestNickname(profile: Pick<GoogleProfile, "name" | "givenName" | "familyName" | "email">): string {
  // Words with at least one letter, stripped of anything a display name may not hold (emoji, symbols).
  const wordsOf = (s: string | null | undefined) =>
    (s ?? "")
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{M}\p{N}'-]/gu, ""))
      .filter((w) => /\p{L}/u.test(w));
  const words = wordsOf(profile.name);
  const local = wordsOf((profile.email.split("@")[0] ?? "").replace(/[._\-+0-9]+/g, " "));
  const givenWords = wordsOf(profile.givenName);
  const given = givenWords[0] ?? words[0] ?? (local[0] ? capitalize(local[0]) : null);
  const family = wordsOf(profile.familyName)[0] ?? (givenWords.length ? words.find((w) => !givenWords.includes(w)) : words[1]) ?? (local[1] ? capitalize(local[1]) : null);
  const clean = (s: string) =>
    s
      .replace(/[^\p{L}\p{M}\p{N} .'\-_]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LIMITS.displayName.max)
      .trim();
  const reserved = (s: string) => RESERVED_DISPLAY_NAME_TERMS.some((term) => normalizeForSearch(s).includes(term));
  for (const candidate of [given && family ? `${given} ${family.charAt(0).toLocaleUpperCase("bs")}.` : null, given]) {
    const value = candidate ? clean(candidate) : "";
    if (value.length >= LIMITS.displayName.min && !reserved(value)) return value;
  }
  return "Komšija";
}
