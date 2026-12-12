// `/pozivnica?token=…`: the link from a worker invitation e-mail (Phase 14.4, ADR 026). Shows which
// institution invites whom, sends guests to sign in (or register) with the invited address and back, and
// accepts the invitation with the signed-in account. The API checks the address and the token again.
import { HardHat, Loader2, MailWarning } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { FormAlert } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/features/auth/auth-api";
import { useSession } from "@/features/session/session";
import { isApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useAcceptInvitation, useInvitationPreview } from "./work-api";
import "@/i18n/areas/work";

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { user, isPending: sessionPending } = useSession();
  const preview = useInvitationPreview(token, !sessionPending);
  const accept = useAcceptInvitation();
  const logout = useLogout();
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const back = encodeURIComponent(`/pozivnica?token=${token}`);

  const invalid = token.length < 20 || (preview.isError && isApiError(preview.error) && preview.error.status === 400);
  if (invalid) {
    return (
      <div className="text-center">
        <title>{`${t("work.invitation.invalidTitle")} · MojGrad.ba`}</title>
        <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-coral-100 text-coral-700">
          <MailWarning className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-h1 text-ink-900">{t("work.invitation.invalidTitle")}</h1>
        <p className="mt-3 text-body text-ink-700">{t("work.invitation.invalidText")}</p>
      </div>
    );
  }
  if (preview.isError) {
    return (
      <div className="text-center">
        <title>{`${t("work.invitation.title")} · MojGrad.ba`}</title>
        <h1 className="text-h1 text-ink-900">{t("work.invitation.title")}</h1>
        <div className="mt-6 text-left">
          <FormAlert>{(isApiError(preview.error) && preview.error.detail) || t("forms.genericError")}</FormAlert>
        </div>
        <Button className="mt-6" variant="secondary" onClick={() => void preview.refetch()}>
          {t("actions.retry")}
        </Button>
      </div>
    );
  }
  const inv = preview.data;
  if (!inv || sessionPending) {
    return (
      <div role="status" className="py-8 text-center">
        <title>{`${t("work.invitation.title")} · MojGrad.ba`}</title>
        <Loader2 className="mx-auto size-10 animate-spin text-brand-600" aria-hidden="true" />
        <p className="mt-4 text-body font-semibold text-ink-800">{t("work.invitation.checking")}</p>
      </div>
    );
  }

  return (
    <div>
      <title>{`${t("work.invitation.title")} · MojGrad.ba`}</title>
      <span className="flex size-16 items-center justify-center rounded-3xl bg-brand-100 text-brand-700">
        <HardHat className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-6 text-caption font-bold text-brand-700 uppercase">{t("work.invitation.title")}</p>
      <h1 className="mt-1 text-h1 text-ink-900">{t("work.invitation.heading", { institution: inv.institution.name })}</h1>
      <p className="mt-1 text-body-sm font-semibold text-ink-600">{inv.institution.cityName}</p>
      <p className="mt-4 text-body text-ink-800">{t("work.invitation.what")}</p>
      <p className="mt-3 text-body-sm wrap-anywhere text-ink-700">{t("work.invitation.sentTo", { email: inv.email, date: formatDateTime(inv.expiresAt) })}</p>

      {error && (
        <div className="mt-5">
          <FormAlert>{error.message}</FormAlert>
        </div>
      )}

      {user ? (
        <div className="mt-7 space-y-3">
          <Button
            data-key-action
            size="lg"
            className="w-full"
            loading={accept.isPending}
            onClick={() => {
              setError(null);
              accept.mutate(token, {
                onSuccess: (res) => {
                  toast.success(t("work.invitation.accepted", { institution: res.institution.name }));
                  void navigate("/zadaci", { replace: true });
                },
                onError: (err) =>
                  setError({ code: isApiError(err) ? err.code : "UNKNOWN", message: (isApiError(err) && err.detail) || t("forms.genericError") }),
              });
            }}
          >
            {t("work.invitation.accept")}
          </Button>
          {error?.code === "INVITATION_EMAIL_MISMATCH" && (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              loading={logout.isPending}
              // Signed out, straight to sign-in with the right account, and back here.
              onClick={() => logout.mutate(undefined, { onSettled: () => void navigate(`/prijavi-se?next=${back}`, { replace: true }) })}
            >
              {t("work.invitation.otherAccount")}
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-7">
          <p className="text-body-sm font-semibold wrap-anywhere text-ink-900">{t("work.invitation.signInFirst", { email: inv.email })}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button asChild size="lg">
              <Link to={`/prijavi-se?next=${back}`}>{t("work.invitation.signIn")}</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to={`/registracija?next=${back}`}>{t("work.invitation.register")}</Link>
            </Button>
          </div>
          <p className="mt-3 text-caption text-ink-600">{t("work.invitation.registerHint")}</p>
        </div>
      )}
    </div>
  );
}
