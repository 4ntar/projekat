// The one gate for citizen actions (ADR 029): reports, votes, citizen comments, flags, feedback and initiatives.
import { forbidden, unauthenticated } from "../errors/app-error.ts";
import type { Actor } from "./actor.ts";
import { citizenRefusal, type PolicyContext } from "./policies.ts";

export const INSTITUTION_ACCOUNT_DETAIL = "Ovo je račun institucije. Prijave, podršku i komentare šalju građani sa svojih računa.";

/** Throws why the actor may not act as a citizen right now; `verifyDetail` names the action for an unverified e-mail. */
export function assertCitizen(
  actor: Actor | null,
  ctx: Pick<PolicyContext, "mailEnabled">,
  verifyDetail = "Potvrdi e-mail adresu da možeš učestvovati.",
): asserts actor is Actor {
  switch (citizenRefusal(actor, ctx)) {
    case null:
      return;
    case "UNAUTHENTICATED":
      throw unauthenticated();
    case "ACCOUNT_SUSPENDED":
      throw forbidden("Račun je privremeno ograničen.", "ACCOUNT_SUSPENDED");
    case "INSTITUTION_ACCOUNT":
      throw forbidden(INSTITUTION_ACCOUNT_DETAIL, "INSTITUTION_ACCOUNT");
    case "EMAIL_NOT_VERIFIED":
      throw forbidden(verifyDetail, "EMAIL_NOT_VERIFIED");
  }
}
