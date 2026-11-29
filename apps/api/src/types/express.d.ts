import type { Actor } from "../core/auth/actor.ts";

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      actor: Actor | null;
      /** Raw session token of the current request (set by the session middleware). */
      sessionToken?: string;
    }
  }
}

export {};
