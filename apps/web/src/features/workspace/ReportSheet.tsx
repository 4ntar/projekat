import type { ImageKind, ReportDetail, ReportSeverity, ReportStatus } from "@mojgrad/shared";
import { allowedTransitions, LIMITS, REPORT_SEVERITIES, transitionRequirements } from "@mojgrad/shared";
import { AlertTriangle, Camera, ExternalLink, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "@/lib/toast";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Button } from "@/components/ui/button";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Comments } from "@/features/reports/Comments";
import { compressImage } from "@/features/report-wizard/image-compress";
import { uploadImage, useReport } from "@/features/reports/reports-api";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { FieldWorkTab } from "@/features/work/FieldWorkTab";
import { useAssign, useChangeStatus, useTriage, useWorkspaceContext } from "./workspace-api";
import "@/i18n/areas/workspace";

const selectClass = cn(fieldControlClasses, "h-12 px-4 pr-10 text-body");
export type ReportSheetTab = "status" | "assign" | "triage" | "respond" | "field";
const TABS: readonly ReportSheetTab[] = ["status", "assign", "triage", "respond", "field"];

/** Steps that can carry photos from the field (the API attaches them to the status change). */
const EVIDENCE_KIND: Partial<Record<ReportStatus, Extract<ImageKind, "PROGRESS" | "RESOLUTION">>> = {
  PLANNED: "PROGRESS",
  IN_PROGRESS: "PROGRESS",
  RESOLVED: "RESOLUTION",
};
type EvidenceItem = { localId: string; preview: string; imageId: string | null; failed: boolean };

/** Optional photos for a progress or resolution step: uploaded right away, attached by the status change. */
function EvidencePicker({ kind, items, setItems }: { kind: "PROGRESS" | "RESOLUTION"; items: EvidenceItem[]; setItems: Dispatch<SetStateAction<EvidenceItem[]>> }) {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  const inputRef = useRef<HTMLInputElement>(null);
  const full = items.length >= LIMITS.staffImagesPerTransition;
  const add = (files: FileList | null) => {
    for (const file of [...(files ?? [])].slice(0, LIMITS.staffImagesPerTransition - items.length)) {
      const localId = crypto.randomUUID();
      setItems((list) => [...list, { localId, preview: URL.createObjectURL(file), imageId: null, failed: false }]);
      const settle = (patch: Partial<EvidenceItem>) => setItems((list) => list.map((x) => (x.localId === localId ? { ...x, ...patch } : x)));
      void compressImage(file)
        .then((blob) => uploadImage(blob, kind, () => undefined))
        .then((img) => settle({ imageId: img.imageId }))
        .catch(() => settle({ failed: true }));
    }
  };
  const remove = (item: EvidenceItem) => {
    URL.revokeObjectURL(item.preview);
    setItems((list) => list.filter((x) => x.localId !== item.localId));
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-body-sm font-bold text-ink-900">{t("workspace.status.photos")}</p>
        <span className="text-caption text-ink-600">{t("forms.optional")}</span>
      </div>
      <p className="mt-0.5 text-caption text-ink-600">{kind === "RESOLUTION" ? t("workspace.status.photosHintResolved") : t("workspace.status.photosHintProgress")}</p>
      {items.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((item, i) => (
            <li key={item.localId} className="relative size-16 overflow-hidden rounded-2xl bg-ink-100">
              <img src={item.preview} alt="" className="size-full object-cover" />
              {(!item.imageId || item.failed) && (
                <span className="absolute inset-0 flex items-center justify-center bg-ink-950/45 text-white">
                  {item.failed ? (
                    <AlertTriangle className="size-5" aria-label={t("workspace.status.uploadFailed")} />
                  ) : (
                    <Loader2 className="size-5 animate-spin" aria-label={t("workspace.status.uploading")} />
                  )}
                </span>
              )}
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={t("workspace.status.removePhoto", { n: i + 1 })}
                className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-white/95 text-ink-800 shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.some((x) => x.failed) && (
        <p role="alert" className="mt-2 text-caption font-semibold text-danger-fg">
          {t("workspace.status.uploadFailed")}
        </p>
      )}
      {!full && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-2"
          disabled={!online}
          aria-describedby={online ? undefined : "status-photos-offline"}
          onClick={() => inputRef.current?.click()}
        >
          <Camera aria-hidden="true" />
          {t("workspace.status.addPhoto")}
        </Button>
      )}
      {!online && (
        <p id="status-photos-offline" className="mt-2 text-caption font-semibold text-ink-700">
          {t("workspace.status.offlinePhotos")}
        </p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function StatusForm({ r }: { r: ReportDetail }) {
  const { t } = useTranslation();
  const change = useChangeStatus();
  const targets = allowedTransitions(r.status);
  const [chosen, setChosen] = useState<ReportStatus | "">("");
  // Derived, so a refetch after a conflict (new status, new allowed steps) never leaves a stale choice.
  const to: ReportStatus | "" = chosen && targets.includes(chosen) ? chosen : (targets[0] ?? "");
  const [reason, setReason] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [dupNumber, setDupNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<EvidenceItem[]>([]);
  // Previews are object URLs: release them when the sheet closes.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);
  if (!targets.length) return <p className="text-body-sm text-ink-600">{t("workspace.status.terminal")}</p>;
  const req = to ? transitionRequirements(r.status, to) : null;
  const evidenceKind = to ? EVIDENCE_KIND[to] : undefined;
  const evidenceIds = evidenceKind ? photos.flatMap((p) => (p.imageId && !p.failed ? [p.imageId] : [])) : [];
  const uploading = !!evidenceKind && photos.some((p) => !p.imageId && !p.failed);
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
        body: {
          expectedStatus: r.status,
          toStatus: to,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          isPublic,
          ...(duplicateOfId ? { duplicateOfId } : {}),
          ...(evidenceIds.length ? { evidenceImageIds: evidenceIds } : {}),
        },
      });
      toast.success(t("workspace.status.done", { status: t(`status.${to}`) }));
      setReason("");
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setPhotos([]);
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
              <input type="radio" name="to-status" value={s} checked={to === s} onChange={() => setChosen(s)} className="sr-only" />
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
      {evidenceKind && <EvidencePicker kind={evidenceKind} items={photos} setItems={setPhotos} />}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink-50 p-3">
        <label htmlFor="status-public" className="text-body-sm font-semibold text-ink-800">
          {t("workspace.status.public")}
        </label>
        <Switch id="status-public" checked={isPublic} onCheckedChange={setIsPublic} />
      </div>
      <Button className="w-full" loading={change.isPending} disabled={!to || uploading || (req?.reasonRequired && !reason.trim())} onClick={() => void submit()}>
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

/** Quick triage side sheet (DESIGN_SYSTEM §12.5): status, assignment, assessment, official reply, field work. */
export function ReportSheet({ number, onClose, initialTab = "status" }: { number: number | null; onClose: () => void; initialTab?: ReportSheetTab }) {
  const { t } = useTranslation();
  const report = useReport(number ?? undefined);
  const ctx = useWorkspaceContext();
  const [tab, setTab] = useState<ReportSheetTab>(initialTab);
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
              {/* Five tabs need about 320 px in one row: below that the row wraps instead of spilling out of the
                  sheet (VA-47), and the buttons grow to fill each line. */}
              <div role="tablist" aria-label={t("workspace.title")} className="glass flex flex-wrap gap-y-1 rounded-3xl p-1">
                {TABS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={cn(
                      "h-9 grow rounded-full px-2 text-caption font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:text-body-sm",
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
                {tab === "field" && <FieldWorkTab r={r} />}
                {tab === "respond" && <Comments report={{ id: r.id, number: r.number, commentCount: r.commentCount }} canComment={r.permissions.canAnswerOfficially} officialInstitutionId={ctx.data?.memberships.find((m) => m.city.slug === r.city.slug)?.institution.id} />}
              </div>
            </div>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
