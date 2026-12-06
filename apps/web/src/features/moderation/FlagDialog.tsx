import type { FlaggableType, FlagReason } from "@mojgrad/shared";
import { FLAG_REASONS } from "@mojgrad/shared";
import { useMutation } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";

/** "Prijavi neprikladan sadržaj" for reports, comments, photos and users (one open flag per target). */
export function FlagDialog({ targetType, targetId, trigger }: { targetType: FlaggableType; targetId: string; trigger?: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FlagReason>("SPAM");
  const [details, setDetails] = useState("");
  const [dupNumber, setDupNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reasons = FLAG_REASONS.filter((r) => r !== "POSSIBLE_DUPLICATE" || targetType === "report");
  const flag = useMutation({
    mutationFn: async () => {
      let candidateReportId: string | undefined;
      if (reason === "POSSIBLE_DUPLICATE" && dupNumber) {
        candidateReportId = (await api<{ data: { id: string } }>(`/reports/ref/${Number(dupNumber)}`)).data.id;
      }
      return api("/moderation/flags", {
        method: "POST",
        body: { targetType, targetId, reason, ...(details.trim() ? { details: details.trim() } : {}), ...(candidateReportId ? { candidateReportId } : {}) },
      });
    },
    onSuccess: () => {
      toast.success(t("flag.thanks"));
      setOpen(false);
      setDetails("");
    },
    onError: (err) => setError(applyServerErrors(err, () => undefined, t("forms.genericError"))),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), setError(null))}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="tertiary" size="sm">
            <Flag aria-hidden="true" />
            {t("flag.action")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("flag.title")}</DialogTitle>
          <DialogDescription>{t("flag.lead")}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <fieldset>
            <legend className="text-body-sm font-bold text-ink-900">{t("flag.reason")}</legend>
            <div className="mt-2 grid gap-2">
              {reasons.map((r) => (
                <label
                  key={r}
                  className={cn(
                    "grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 rounded-2xl p-3 ring-1 ring-ink-200 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-300",
                    reason === r ? "bg-brand-50 ring-brand-400" : "hover:bg-ink-50",
                  )}
                >
                  <input type="radio" name="flag-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="row-span-2 mt-1 accent-[var(--color-brand-600)]" />
                  <span className="text-body-sm font-bold text-ink-900">{t(`flag.reasons.${r}.label`)}</span>
                  <span className="text-caption text-ink-600">{t(`flag.reasons.${r}.hint`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {reason === "POSSIBLE_DUPLICATE" && (
            <FormField label={t("flag.duplicateNumber")} optional>
              {(c) => <Input {...c} inputMode="numeric" value={dupNumber} onChange={(e) => setDupNumber(e.target.value.replace(/\D/g, ""))} placeholder="1234" />}
            </FormField>
          )}
          <FormField label={t("flag.details")} optional>
            {(c) => <Textarea {...c} rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />}
          </FormField>
          <Button className="w-full" loading={flag.isPending} onClick={() => flag.mutate()}>
            {t("flag.submit")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
