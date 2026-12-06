import type { ReportDetail } from "@mojgrad/shared";
import { CircleCheckBig, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import { FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/client";
import { useResolutionFeedback } from "./engagement-api";

/**
 * J8 (docs/USER_FLOWS.md): on a resolved report, verified citizens confirm the fix or say it is not
 * resolved (with a reason, reviewed by staff). Everyone sees the counts.
 */
export function ResolutionFeedback({ report: r }: { report: ReportDetail }) {
  const { t } = useTranslation();
  const send = useResolutionFeedback(r);
  const [notResolved, setNotResolved] = useState(false);
  const [reason, setReason] = useState("");
  const counts = r.resolutionFeedback;
  if (!r.permissions.canGiveFeedback && !counts?.confirmed && !counts?.notResolved) return null;

  const submit = (type: "CONFIRMED_RESOLVED" | "NOT_RESOLVED") =>
    send.mutate(
      { type, ...(type === "NOT_RESOLVED" && reason.trim() ? { comment: reason.trim() } : {}) },
      {
        onSuccess: () => toast.success(type === "CONFIRMED_RESOLVED" ? t("resolution.thanksConfirmed") : t("resolution.thanksNotResolved")),
        onError: (err) => toast.error(isApiError(err) && err.detail ? err.detail : t("forms.genericError")),
      },
    );

  return (
    <section className="surface-card p-5" aria-labelledby="resolution-feedback-title">
      <h2 id="resolution-feedback-title" className="text-title text-ink-900">
        {t("resolution.title")}
      </h2>
      {(!!counts?.confirmed || !!counts?.notResolved) && (
        <ul className="mt-3 space-y-1.5 text-body-sm font-semibold text-ink-700">
          {!!counts?.confirmed && (
            <li className="flex items-center gap-2">
              <CircleCheckBig className="size-4 text-status-resolved-fg" aria-hidden="true" />
              {t("resolution.confirmed", { count: counts.confirmed })}
            </li>
          )}
          {!!counts?.notResolved && (
            <li className="flex items-center gap-2">
              <RotateCcw className="size-4 text-ink-600" aria-hidden="true" />
              {t("resolution.notResolved", { count: counts.notResolved })}
            </li>
          )}
        </ul>
      )}
      {r.permissions.canGiveFeedback &&
        (notResolved ? (
          <div className="mt-4 space-y-3">
            <FormField label={t("resolution.reason")}>
              {(c) => (
                <Textarea {...c} rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("resolution.reasonPlaceholder")} />
              )}
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" loading={send.isPending} disabled={!reason.trim()} onClick={() => submit("NOT_RESOLVED")}>
                {t("resolution.send")}
              </Button>
              <Button size="sm" variant="tertiary" onClick={() => setNotResolved(false)}>
                {t("actions.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" loading={send.isPending} onClick={() => submit("CONFIRMED_RESOLVED")}>
              <CircleCheckBig aria-hidden="true" />
              {t("resolution.yes")}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setNotResolved(true)}>
              <RotateCcw aria-hidden="true" />
              {t("resolution.no")}
            </Button>
          </div>
        ))}
    </section>
  );
}
