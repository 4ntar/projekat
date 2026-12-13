import type { RequestHandler } from "express";
import { forbidden, unauthenticated } from "../errors/app-error.ts";
import type { AuthRequirement } from "../http/define-route.ts";

/**
 * Coarse, route-level gate. Resource-level rules (ownership, city scope, state) are
 * enforced again in services via core/auth/policies.ts (docs/SECURITY.md §5).
 */
export function createAuthGuard(options: { mailEnabled: boolean }) {
  return (requirement: AuthRequirement, route: { beforeFirstPassword?: boolean } = {}): RequestHandler =>
    (_req, res, next) => {
      if (requirement === "public") return next();
      const actor = res.locals.actor;
      if (!actor) {
        throw res.locals.sessionExpired
          ? unauthenticated("Sesija je istekla. Prijavi se ponovo.", "SESSION_EXPIRED")
          : unauthenticated();
      }
      if (actor.status === "SUSPENDED") {
        throw forbidden("Tvoj nalog je privremeno suspendovan.", "ACCOUNT_SUSPENDED");
      }
      // An account its institution made answers nothing else until the worker has chosen their own password and
      // accepted the terms (ADR 030). Public routes (the session, sign-out) returned above.
      if (actor.mustChangePassword && !route.beforeFirstPassword) {
        throw forbidden("Prvo izaberi svoju lozinku i prihvati uslove korištenja.", "PASSWORD_CHANGE_REQUIRED");
      }
      switch (requirement) {
        case "user":
          return next();
        case "verified":
          if (options.mailEnabled && !actor.emailVerified) {
            throw forbidden("Potvrdi e-mail adresu da bi nastavio/la.", "EMAIL_NOT_VERIFIED");
          }
          return next();
        case "staff":
          if (actor.memberships.length === 0) throw forbidden();
          return next();
        case "worker":
          if (actor.workerMemberships.length === 0) throw forbidden();
          return next();
        // The city overview: city and municipal leadership (ADR 027), staff (the „Uvid" tab, Phase 15.2) and a Super
        // Admin (any city). The service checks the city.
        case "overview":
          if (actor.leadershipMemberships.length === 0 && actor.memberships.length === 0 && actor.role !== "SUPER_ADMIN") throw forbidden();
          return next();
        case "moderator":
          if (actor.role !== "MODERATOR" && actor.role !== "SUPER_ADMIN") throw forbidden();
          return next();
        case "superAdmin":
          if (actor.role !== "SUPER_ADMIN") throw forbidden();
          return next();
      }
    };
}
