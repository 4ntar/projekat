import type { AdminInstitution, AdminStats, AdminUser, AuditLogEntry, InstitutionMember, InstitutionVerification, MembershipRole, UserRole } from "@mojgrad/shared";
import { AUDIT_ACTIONS, INSTITUTION_VERIFICATIONS, LEADERSHIP_INSTITUTION_TYPES, REPORT_STATUSES, USER_ROLES, isAuditAction, isAuditEntityType } from "@mojgrad/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Search, UserMinus, UserPlus } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { toast } from "@/lib/toast";
import { FormAlert, FormField, PasswordInput, applyServerErrors } from "@/components/forms/FormField";
import { EmailAddress } from "@/components/patterns/EmailAddress";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, buildUrl, isApiError } from "@/lib/api/client";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import "@/i18n/areas/admin";

const TABS = ["pregled", "korisnici", "institucije", "audit"] as const;
type Tab = (typeof TABS)[number];
type Paged<T> = { data: T[]; meta: { page: number; total: number; totalPages: number } };
const selectClass = cn(fieldControlClasses, "h-10 w-auto rounded-full px-3 pr-8 text-body-sm font-semibold");
const failToast = (fallback: string) => (err: unknown) => toast.error(isApiError(err) ? (err.detail ?? fallback) : fallback);

function Card({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("surface-card p-5 sm:p-6", className)}>
      <h2 className="text-h3 text-ink-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Overview() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api<{ data: AdminStats }>("/admin/stats").then((r) => r.data) });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const s = q.data;
  if (!s) return <Skeleton className="h-64 rounded-[28px]" />;
  const tiles = [
    [t("admin.stats.users"), s.users.total],
    [t("admin.stats.staff"), s.users.staff],
    [t("admin.stats.reports"), s.reports.total],
    [t("admin.stats.openFlags"), s.flags.open],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="surface-card p-5">
            <p className="text-overline text-ink-600 uppercase">{label}</p>
            <p className="mt-2 text-kpi text-ink-900 tabular">{formatNumber(value)}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={t("admin.stats.byStatus")}>
          <ul className="grid grid-cols-2 gap-2 text-body-sm">
            {REPORT_STATUSES.map((st) => (
              <li key={st} className="flex justify-between rounded-2xl bg-ink-50 px-3 py-2">
                <span className="text-ink-700">{t(`status.${st}`)}</span>
                <span className="font-bold text-ink-900 tabular">{formatNumber(s.reports.byStatus[st])}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-caption text-ink-600">{t("admin.stats.hidden", { count: s.reports.hidden })}</p>
        </Card>
        <Card title={t("admin.stats.accounts")}>
          <ul className="space-y-2 text-body-sm">
            {(
              [
                [t("admin.stats.active"), s.users.active],
                [t("admin.stats.suspended"), s.users.suspended],
                [t("admin.stats.moderators"), s.users.moderators],
                [t("admin.stats.superAdmins"), s.users.superAdmins],
                ...INSTITUTION_VERIFICATIONS.map((v) => [t(`admin.verification.${v}`), s.institutions.byVerification[v]] as const),
              ] as const
            ).map(([label, value]) => (
              <li key={label} className="flex justify-between rounded-2xl bg-ink-50 px-3 py-2">
                <span className="text-ink-700">{label}</span>
                <span className="font-bold text-ink-900 tabular">{formatNumber(value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function SuspendDialog({ user }: { user: AdminUser }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const [error, setError] = useState<string | null>(null);
  const suspend = useMutation({
    mutationFn: () => api(`/admin/users/${user.id}/suspend`, { method: "POST", body: { reason: reason.trim(), ...(until ? { until: new Date(`${until}T23:59:00`).toISOString() } : {}) } }),
    onSuccess: () => (toast.success(t("admin.users.suspended")), setOpen(false), void qc.invalidateQueries({ queryKey: ["admin"] })),
    onError: (e) => setError(applyServerErrors(e, () => undefined, t("forms.genericError"))),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="tertiary" className="text-danger-fg">
          {t("admin.users.suspend")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.users.suspendTitle", { name: user.displayName })}</DialogTitle>
          <DialogDescription>{t("admin.users.suspendText")}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <FormField label={t("admin.users.reason")}>{(c) => <Input {...c} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />}</FormField>
          <FormField label={t("admin.users.until")} optional>
            {(c) => <Input {...c} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />}
          </FormField>
          <Button variant="danger" className="w-full" disabled={reason.trim().length < 3} loading={suspend.isPending} onClick={() => suspend.mutate()}>
            {t("admin.users.suspend")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Users() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const users = useQuery({
    queryKey: ["admin", "users", q, page],
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AdminUser>>("/admin/users", { query: { q: q.trim() || undefined, page } }),
  });
  const role = useMutation({
    mutationFn: (p: { id: string; role: UserRole }) => api(`/admin/users/${p.id}/role`, { method: "PATCH", body: { role: p.role } }),
    onSuccess: () => (toast.success(t("admin.users.roleChanged")), void qc.invalidateQueries({ queryKey: ["admin"] })),
    onError: failToast(t("forms.genericError")),
  });
  const unsuspend = useMutation({
    mutationFn: (id: string) => api(`/admin/users/${id}/unsuspend`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
    onError: failToast(t("forms.genericError")),
  });
  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-4 -translate-y-1/2 text-ink-500" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => (setQ(e.target.value), setPage(1))}
          placeholder={t("admin.users.search")}
          aria-label={t("admin.users.search")}
          className="glass h-12 w-full rounded-full pr-4 pl-11 text-body-sm font-medium shadow-xs outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
        />
      </div>
      {users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : !users.data ? (
        <Skeleton className="h-64 rounded-[28px]" />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-body-sm">
            <thead className="bg-ink-50 text-caption font-bold text-ink-600 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">{t("admin.users.user")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.users.role")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.users.status")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.users.lastLogin")}</th>
                <th scope="col" className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {users.data.data.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <span className="block font-bold text-ink-900">{u.displayName}</span>
                    <EmailAddress email={u.email} className="block text-caption text-ink-600" />
                    {u.memberships.map((m) => (
                      <span key={m.institutionName} className="mt-1 mr-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">
                        {m.institutionName}
                      </span>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={t("admin.users.role")}
                      value={u.role}
                      disabled={u.status === "DELETED"}
                      onChange={(e) => role.mutate({ id: u.id, role: e.target.value as UserRole })}
                      className={selectClass}
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {t(`admin.roles.${r}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2.5 py-1 text-caption font-bold", u.status === "ACTIVE" ? "bg-success-tint text-success-fg" : u.status === "SUSPENDED" ? "bg-danger-tint text-danger-fg" : "bg-ink-100 text-ink-600")}>
                      {t(`admin.userStatus.${u.status}`)}
                    </span>
                    {u.suspensionReason && <span className="mt-1 block text-caption text-ink-600">{u.suspensionReason}</span>}
                  </td>
                  <td className="px-4 py-3 text-ink-700">{u.lastLoginAt ? formatRelative(u.lastLoginAt) : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    {u.status === "ACTIVE" && <SuspendDialog user={u} />}
                    {u.status === "SUSPENDED" && (
                      <Button size="sm" variant="secondary" loading={unsuspend.isPending && unsuspend.variables === u.id} onClick={() => unsuspend.mutate(u.id)}>
                        {t("admin.users.unsuspend")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-ink-100 px-4 py-3 text-body-sm text-ink-700">
            <span>{t("admin.total", { count: users.data.meta.total })}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("actions.back")}
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= users.data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                {t("actions.next")}
              </Button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function Members({ inst }: { inst: AdminInstitution }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MembershipRole>("OFFICER");
  const members = useQuery({ queryKey: ["admin", "members", inst.slug], queryFn: () => api<{ data: InstitutionMember[] }>(`/institutions/${inst.slug}/members`).then((r) => r.data) });
  const grant = useMutation({
    mutationFn: () => api(`/institutions/${inst.slug}/members`, { method: "POST", body: { userEmail: email.trim(), role } }),
    onSuccess: () => (toast.success(t("admin.members.granted")), setEmail(""), void qc.invalidateQueries({ queryKey: ["admin"] })),
    onError: failToast(t("forms.genericError")),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/institutions/${inst.slug}/members/${id}`, { method: "DELETE" }),
    onSuccess: () => (toast.success(t("admin.members.revoked")), void qc.invalidateQueries({ queryKey: ["admin"] })),
    onError: failToast(t("forms.genericError")),
  });
  return (
    <div className="mt-3 space-y-3 rounded-3xl bg-ink-50 p-4">
      <ul className="space-y-2">
        {(members.data ?? []).map((m) => (
          <li key={m.membershipId} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-body-sm font-bold text-ink-900">{m.user.displayName}</span>
              <span className="block text-caption text-ink-600">
                <EmailAddress email={m.user.email} /> · {t(`admin.memberRoles.${m.role}`)}
                {m.department ? ` · ${m.department.name}` : ""}
              </span>
            </span>
            <Button size="sm" variant="tertiary" className="text-danger-fg" loading={revoke.isPending && revoke.variables === m.membershipId} onClick={() => revoke.mutate(m.membershipId)}>
              <UserMinus aria-hidden="true" />
              {t("admin.members.revoke")}
            </Button>
          </li>
        ))}
        {members.data?.length === 0 && <li className="text-body-sm text-ink-600">{t("admin.members.none")}</li>}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          grant.mutate();
        }}
      >
        <label className="min-w-[14rem] flex-1">
          <span className="sr-only">{t("admin.members.email")}</span>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder={t("admin.members.email")} className="h-10" />
        </label>
        <label>
          <span className="sr-only">{t("admin.users.role")}</span>
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={selectClass}>
            <option value="OFFICER">{t("admin.memberRoles.OFFICER")}</option>
            <option value="INSTITUTION_ADMIN">{t("admin.memberRoles.INSTITUTION_ADMIN")}</option>
            <option value="WORKER">{t("admin.memberRoles.WORKER")}</option>
            {/* City and municipal leadership (ADR 027): only a city administration, a municipality or a district government. */}
            {(LEADERSHIP_INSTITUTION_TYPES as readonly string[]).includes(inst.type) && <option value="LEADERSHIP">{t("admin.memberRoles.LEADERSHIP")}</option>}
          </select>
        </label>
        <Button type="submit" size="sm" loading={grant.isPending} disabled={!email.includes("@")}>
          <UserPlus aria-hidden="true" />
          {t("admin.members.grant")}
        </Button>
      </form>
    </div>
  );
}

function VerificationDialog({ inst }: { inst: AdminInstitution }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<InstitutionVerification>(inst.verification);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api(`/admin/institutions/${inst.id}/verification`, { method: "PATCH", body: { verification: value, password } }),
    onSuccess: () => (toast.success(t("admin.institutions.verificationSaved")), setOpen(false), setPassword(""), void qc.invalidateQueries({ queryKey: ["admin"] })),
    onError: (e) => setError(applyServerErrors(e, () => undefined, t("forms.genericError"))),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary">
          {t(`admin.verification.${inst.verification}`)}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.institutions.verificationTitle")}</DialogTitle>
          <DialogDescription>{t("admin.institutions.verificationText")}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <FormField label={t("admin.institutions.verification")}>
            {(c) => (
              <select {...c} value={value} onChange={(e) => setValue(e.target.value as InstitutionVerification)} className={cn(fieldControlClasses, "h-12 px-4")}>
                {INSTITUTION_VERIFICATIONS.map((v) => (
                  <option key={v} value={v}>
                    {t(`admin.verification.${v}`)}
                  </option>
                ))}
              </select>
            )}
          </FormField>
          <FormField label={t("admin.institutions.password")}>{(c) => <PasswordInput {...c} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />}</FormField>
          <Button className="w-full" disabled={!password} loading={save.isPending} onClick={() => save.mutate()}>
            {t("actions.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Institutions() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "institutions"], queryFn: () => api<{ data: AdminInstitution[] }>("/admin/institutions").then((r) => r.data) });
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (!list.data) return <Skeleton className="h-64 rounded-[28px]" />;
  return (
    <ul className="space-y-3">
      {list.data.map((i) => (
        <li key={i.id} className="surface-card p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-body font-bold text-ink-900">{i.name}</span>
              <span className="block text-caption text-ink-600">
                {i.city.name} · {t(`home.institutionTypes.${i.type}`)} · {t("admin.institutions.members", { count: i.memberCount })}
              </span>
            </span>
            <VerificationDialog inst={i} />
            <Button size="sm" variant="tertiary" aria-expanded={open === i.id} onClick={() => setOpen((o) => (o === i.id ? null : i.id))}>
              {t("admin.institutions.manageMembers")}
            </Button>
          </div>
          {open === i.id && <Members inst={i} />}
        </li>
      ))}
    </ul>
  );
}

function Audit() {
  const { t } = useTranslation();
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "audit", action, page],
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AuditLogEntry>>("/admin/audit-logs", { query: { action: action.trim() || undefined, page } }),
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="max-w-full">
          <span className="sr-only">{t("admin.audit.action")}</span>
          {/* Labelled list instead of free text: nobody has to know the codes (the API filters by prefix, so an exact code matches itself). */}
          <select value={action} onChange={(e) => (setAction(e.target.value), setPage(1))} className={cn(selectClass, "h-11 max-w-full")}>
            <option value="">{t("admin.audit.allActions")}</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {t(`admin.audit.actions.${a}`)}
              </option>
            ))}
          </select>
        </label>
        <Button asChild variant="secondary" size="sm">
          <a href={buildUrl("/admin/audit-logs/export.csv", { action: action.trim() || undefined })} download>
            <Download aria-hidden="true" />
            {t("admin.audit.export")}
          </a>
        </Button>
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <Skeleton className="h-64 rounded-[28px]" />
      ) : (
        <div className="surface-card overflow-hidden">
          {/* Scrolls sideways on narrow screens and has no controls inside, so the scroller itself takes focus (keyboard scrolling). */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be focusable (WCAG 2.1.1, axe scrollable-region-focusable) */}
          <div tabIndex={0} role="region" aria-label={t("admin.tabs.audit")} className="overflow-x-auto outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-inset">
          <table className="w-full min-w-[760px] text-left text-body-sm">
            <thead className="bg-ink-50 text-caption font-bold text-ink-600 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">{t("admin.audit.when")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.audit.actor")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.audit.action")}</th>
                <th scope="col" className="px-4 py-3">{t("admin.audit.entity")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {q.data.data.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-body-sm text-ink-600">
                    {t("admin.audit.empty")}
                  </td>
                </tr>
              )}
              {q.data.data.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-700">{formatDateTime(e.occurredAt)}</td>
                  <td className="px-4 py-3">{e.actor?.displayName ?? t("admin.audit.system")}</td>
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-ink-900">{isAuditAction(e.action) ? t(`admin.audit.actions.${e.action}`) : e.action}</span>
                    <code className="block font-mono text-caption text-ink-600">{e.action}</code>
                  </td>
                  <td className="px-4 py-3 text-caption text-ink-600">
                    {isAuditEntityType(e.entityType) ? t(`admin.audit.entities.${e.entityType}`) : e.entityType} ·{" "}
                    {/* UUIDv7 starts with the timestamp, so the head is the same for entries a minute apart; show the random tail. */}
                    <code className="font-mono" title={e.entityId}>
                      {e.entityId.slice(-8)}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="flex items-center justify-between border-t border-ink-100 px-4 py-3 text-body-sm text-ink-700">
            <span>{t("admin.total", { count: q.data.meta.total })}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("actions.back")}
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= q.data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                {t("actions.next")}
              </Button>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/** `/admin`: Super Admin area (users, institutions and memberships, audit log). */
export function Component() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab: Tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as Tab) : "pregled";
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (k: Tab) => setParams(k === "pregled" ? {} : { tab: k }, { replace: true });
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("admin.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("admin.title")}</h1>
      {/* WAI-ARIA tabs: one tab stop, arrows / Home / End move and activate. One row; scrolls rather than wraps below 360 px. */}
      <div role="tablist" aria-label={t("admin.title")} className="glass mt-5 inline-flex max-w-full overflow-x-auto rounded-full p-1 shadow-xs">
        {TABS.map((k, i) => (
          <button
            key={k}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={`admin-tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls="admin-panel"
            tabIndex={tab === k ? 0 : -1}
            onClick={() => select(k)}
            onKeyDown={(e) => {
              const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
              if (to === null) return;
              e.preventDefault();
              const j = (to + TABS.length) % TABS.length;
              const next = TABS[j];
              if (next) select(next);
              tabRefs.current[j]?.focus();
            }}
            className={cn(
              "h-10 shrink-0 rounded-full px-3 text-caption font-bold whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:px-4 sm:text-body-sm",
              tab === k ? "bg-ink-900 text-white" : "text-ink-700 hover:text-ink-900",
            )}
          >
            {t(`admin.tabs.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="admin-panel" aria-labelledby={`admin-tab-${tab}`} className="mt-6">
        {tab === "pregled" && <Overview />}
        {tab === "korisnici" && <Users />}
        {tab === "institucije" && <Institutions />}
        {tab === "audit" && <Audit />}
      </div>
    </div>
  );
}
