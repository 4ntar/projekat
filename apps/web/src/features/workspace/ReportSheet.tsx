import type { ReportDetail, ReportSeverity, ReportStatus } from "@mojgrad/shared";
import { allowedTransitions, REPORT_SEVERITIES, transitionRequirements } from "@mojgrad/shared";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Button } from "@/components/ui/button";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Comments } from "@/features/reports/Comments";
import { useReport } from "@/features/reports/reports-api";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useAssign, useChangeStatus, useTriage, useWorkspaceContext } from "./workspace-api";

const selectClass = cn(fieldControlClasses, "h-12 px-4 pr-10 text-body");
type Tab = "status" | "assign" | "triage" | "respond";

function StatusForm({ r }: { r: ReportDetail }) {
  const { t } = useTranslation();
  const change = useChangeStatus();
  const targets = allowedTransitions(r.status);
  const [to, setTo] = useState<ReportStatus | "">(targets[0] ?? "");
  const [reason, setReason] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [dupNumber, setDupNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!targets.length) return <p className="text-body-sm text-ink-600">{t("workspace.status.terminal")}</p>;
  const req = to ? transitionRequirements(r.status, to) : null;
  const submit = async () => {
    if (!to) return;
    setError(null);
    try {
      let duplicateOfId: string | undefined;
      if (req?.duplicateTargetRequired) {
        // The canonical report is entered by its public number; resolve it to an id first.
        const n = Number(dupNumber);
        if (!Number.isInteger(n) || n <= 0) throw new Error(t("workspace.status.duplicateNumber"));
        duplicateOfId = (await api<{ data: ReportDetail }>(`/reports/ref/${n}`)).data.id;
      }
      await change.mutateAsync({
        id: r.id,
        number: r.number,
        body: { expectedStatus: r.status, toStatus: to, ...(reason.trim() ? { reason: reason.trim() } : {}), isPublic, ...(duplicateOfId ? { duplicateOfId } : {}) },
      });
      toast.success(t("workspace.status.done", { status: t(`status.${to}`) }));
      setReason("");
    } catch (err) {
      setError(err instanceof Error && !("status" in err) ? err.message : applyServerErrors(err, () => undefined, t("forms.genericError")));
    }
  };
  return (
    <div className="space-y-4">
      {error && <FormAlert>{error}</FormAlert>}
      <fieldset>
        <legend className="text-body-sm font-bold text-ink-900">{t("workspace.status.to")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {targets.map((s) => (
            <label
              key={s}
              className={cn("cursor-pointer rounded-full ring-offset-2 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-300", to === s && "ring-2 ring-brand-500")}
            >
              <input type="radio" name="to-status" value={s} checked={to === s} onChange={() => setTo(s)} className="sr-only" />
              <StatusPill status={s} />
            </label>
          ))}
        </div>
      </fieldset>
      {req?.duplicateTargetRequired && (
        <FormField label={t("workspace.status.duplicateOf")} hint={t("workspace.status.duplicateHint")}>
          {(c) => <Input {...c} inputMode="numeric" value={dupNumber} onChange={(e) => setDupNumber(e.target.value.replace(/\D/g, ""))} placeholder="1234" />}
        </FormField>
      )}
      <FormField label={req?.reasonRequired ? t("workspace.status.reasonRequired") : t("workspace.status.reason")} optional={!req?.reasonRequired}>
        {(c) => <Textarea {...c} rows={3} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} placeholder={t("workspace.status.reasonPlaceholder")} />}
      </FormField>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink-50 p-3">
        <label htmlFor="status-public" className="text-body-sm font-semibold text-ink-800">
          {t("workspace.status.public")}
        </label>
        <Switch id="status-public" checked={isPublic} onCheckedChange={setIsPublic} />
      </div>
      <Button className="w-full" loading={change.isPending} disabled={!to || (req?.reasonRequired && !reason.trim())} onClick={() => void submit()}>
        {t("workspace.status.submit")}
      </Button>
    </div>
  );
}

function AssignForm({ r }: { r: ReportDetail }) {
  const { t } = useTranslation();
  const ctx = useWorkspaceContext();
  const assign = useAssign();
  const options = (ctx.data?.assignable ?? []).filter((i) => i.citySlug === r.city.slug);
  const current = options.find((o) => o.slug === r.assignment?.institution.slug);
  const [institutionId, setInstitutionId] = useState(current?.id ?? options[0]?.id ?? "");
  const [departmentId, setDepartmentId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const departments = options.find((o) => o.id === institutionId)?.departments ?? [];
  return (
    <div className="space-y-4">
      {error && <FormAlert>{error}</FormAlert>}
      <FormField label={t("workspace.assign.institution")}>
        {(c) => (
          <select {...c} value={institutionId} onChange={(e) => (setInstitutionId(e.target.value), setDepartmentId(""))} className={selectClass}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={t("workspace.assign.department")} optional>
        {(c) => (
          <select {...c} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={selectClass}>
            <option value="">{t("workspace.assign.noDepartment")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={t("workspace.assign.note")} optional>
        {(c) => <Input {...c} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}
      </FormField>
      <Button
        className="w-full"
        loading={assign.isPending}
        disabled={!institutionId}
        onClick={() =>
          assign.mutate(
            { id: r.id, number: r.number, body: { institutionId, ...(departmentId ? { departmentId } : {}), ...(note.trim() ? { note: note.trim() } : {}) } },
            { onSuccess: () => toast.success(t("workspace.assign.done")), onError: (e) => setError(applyServerErrors(e, () => undefined, t("forms.genericError"))) },
          )
        }
      >
        {t("workspace.assign.submit")}
      </Button>
    </div>
  );
}

function TriageForm({ r }: { r: ReportDetail }) {
  const { t } = useTranslation();
  const triage = useTriage();
  const [severity, setSeverity] = useState<ReportSeverity>(r.severity);
  const [eta, setEta] = useState(r.estimatedResolutionAt?.slice(0, 10) ?? "");
  return (
    <div className="space-y-4">
      <FormField label={t("workspace.triage.severity")}>
        {(c) => (
          <select {...c} value={severity} onChange={(e) => setSeverity(e.target.value as ReportSeverity)} className={selectClass}>
            {REPORT_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {t(`severity.${s}`)}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={t("workspace.triage.eta")} hint={t("workspace.triage.etaHint")} optional>
        {(c) => <Input {...c} type="date" value={eta} onChange={(e) => setEta(e.target.value)} />}
      </FormField>
      <Button
        className="w-full"
        variant="secondary"
        loading={triage.isPending}
        onClick={() =>
          triage.mutate(
            { id: r.id, number: r.number, body: { severity, estimatedResolutionAt: eta ? new Date(`${eta}T16:00:00`).toISOString() : null } },
            { onSuccess: () => toast.success(t("workspace.triage.done")), onError: () => toast.error(t("forms.genericError")) },
          )
        }
      >
        {t("workspace.triage.submit")}
      </Button>
    </div>
  );
}

/** Quick triage side sheet (DESIGN_SYSTEM §12.5): status, assignment, assessment, official reply. */
export function ReportSheet({ number, onClose }: { number: number | null; onClose: () => void }) {
  const { t } = useTranslation();
  const report = useReport(number ?? undefined);
  const ctx = useWorkspaceContext();
  const [tab, setTab] = useState<Tab>("status");
  const r = report.data;
  return (
    <Sheet open={number !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{r ? `#${r.number} · ${r.title}` : t("workspace.loading")}</SheetTitle>
          <SheetDescription>{r ? [r.category.name, r.location.addressText, r.location.adminUnit?.name].filter(Boolean).join(" · ") : ""}</SheetDescription>
        </SheetHeader>
        <SheetBody>
          {!r ? (
            <Skeleton className="h-64 rounded-3xl" />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={r.status} />
                <Button asChild variant="tertiary" size="sm">
                  <Link to={`/prijave/${r.number}`} target="_blank" rel="noopener">
                    <ExternalLink aria-hidden="true" />
                    {t("workspace.openFull")}
                  </Link>
                </Button>
              </div>
              <p className="line-clamp-4 rounded-2xl bg-ink-50 p-4 text-body-sm whitespace-pre-line text-ink-800">{r.description}</p>
              <div role="tablist" aria-label={t("workspace.title")} className="glass flex rounded-full p-1">
                {(["status", "assign", "triage", "respond"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={cn(
                      "h-9 flex-1 rounded-full px-2 text-caption font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:text-body-sm",
                      tab === k ? "bg-ink-900 text-white" : "text-ink-700",
                    )}
                  >
                    {t(`workspace.tabs.${k}`)}
                  </button>
                ))}
              </div>
              <div role="tabpanel">
                {tab === "status" && <StatusForm key={r.status} r={r} />}
                {tab === "assign" && <AssignForm r={r} />}
                {tab === "triage" && <TriageForm r={r} />}
                {tab === "respond" && <Comments report={{ id: r.id, number: r.number, commentCount: r.commentCount }} canComment={r.permissions.canComment} officialInstitutionId={ctx.data?.memberships.find((m) => m.city.slug === r.city.slug)?.institution.id} />}
              </div>
            </div>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
