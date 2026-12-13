import { MailWarning } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/session/session";
import { useResendVerification } from "./auth-api";

/** Signed-in but unverified accounts can browse; posting needs a verified e-mail (API_DESIGN S✓). */
export function VerifyEmailBanner() {
  const { t } = useTranslation();
  const { user, isInstitutionAccount } = useSession();
  const resend = useResendVerification();
  // An institution's account takes no part as a citizen (ADR 029), so the banner's "to take part" does not apply.
  if (!user || user.emailVerified || isInstitutionAccount) return null;
  return (
    <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6">
      <div role="status" className="flex flex-col gap-3 rounded-3xl bg-warning-tint p-4 sm:flex-row sm:items-center">
        <MailWarning className="size-6 shrink-0 text-warning-fg" aria-hidden="true" />
        <p className="flex-1 text-body-sm font-semibold text-warning-fg">{resend.isSuccess ? t("auth.verifyBanner.sent") : t("auth.verifyBanner.text")}</p>
        {!resend.isSuccess && (
          <Button size="sm" variant="secondary" loading={resend.isPending} onClick={() => resend.mutate(undefined)}>
            {t("auth.verifyBanner.action")}
          </Button>
        )}
      </div>
    </div>
  );
}
