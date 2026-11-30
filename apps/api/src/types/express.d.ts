import type { Actor } from "../core/auth/actor.ts";

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      actor: Actor | null;
      /** Raw session token of the current request (set by the session middleware). */
      sessionToken?: string;
      /** Per-session CSRF token (synchronizer pattern). */
      csrfToken?: string;
      /** A session cookie was presented but the session is expired or revoked. */
      sessionExpired?: boolean;
    }
  }
}

export {};
