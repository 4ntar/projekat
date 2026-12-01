import type { InstitutionListItem, InstitutionProfile } from "@mojgrad/shared";
import { KPI_MIN_N } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChevronRight, Clock, Globe, Mail, MapPin, Phone, Siren, Timer, TrendingUp, Users } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { api, isApiError } from "@/lib/api/client";
import { InstitutionAnnouncements } from "@/features/news/news-ui";
import { formatDurationHours, formatNumber, formatPercent } from "@/lib/format";

function Monogram({ name, className }: { name: string; className?: string }) {
  const letters = name
    .replace(/—.*/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-[22px] bg-[image:var(--gradient-brand)] font-extrabold text-white shadow-sm ${className ?? "size-14 text-h3"}`} aria-hidden="true">
      {letters}
    </span>
  );
}

/** `/:citySlug/institucije`: who is responsible for what in the city. */
export function DirectoryComponent() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const list = useQuery({
    queryKey: ["institutions", citySlug],
    queryFn: () => api<{ data: InstitutionListItem[] }>("/institutions", { query: { city: citySlug } }).then((r) => r.data),
  });
  const loc = city.data?.localizedNames.bs.loc ?? "";
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("institutions.title", { city: loc })} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("institutions.title", { city: loc })}</h1>
      <p className="mt-2 max-w-2xl text-body-lg text-ink-700">{t("institutions.lead")}</p>
      <div className="mt-6">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-[28px]" />
            ))}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {list.data.map((i) => (
              <li key={i.slug}>
                <Link
                  to={`/institucije/${i.slug}`}
                  className="surface-card flex items-center gap-4 p-4 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  <Monogram name={i.name} className="size-12 text-body" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-bold text-ink-900">{i.name}</span>
                    <span className="mt-0.5 block text-caption text-ink-600">
                      {t(`home.institutionTypes.${i.type}`)} · {t("institutions.open", { count: i.assignedOpen })}
                    </span>
                    {i.verification === "SIMULATED" && <SimulationBadge className="mt-2" />}
                  </span>
                  <ChevronRight className="size-5 text-ink-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value, note }: { icon: ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="surface-card p-4">
      <p className="flex items-center gap-1.5 text-caption font-bold text-ink-600">
        {icon}
        {label}
      </p>
      <p className="mt-2 text-h2 text-ink-900 tabular">{value}</p>
      {note && <p className="mt-1 text-caption text-ink-600">{note}</p>}
    </div>
  );
}

/** `/institucije/:slug`: public profile (spec Addendum A). */
export function ProfileComponent() {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const q = useQuery({
    queryKey: ["institution", slug],
    queryFn: () => api<{ data: InstitutionProfile }>(`/institutions/${encodeURIComponent(slug)}`).then((r) => r.data),
    retry: (n, err) => !(isApiError(err) && err.status === 404) && n < 2,
  });
  if (q.isError && isApiError(q.error) && q.error.status === 404) {
    return <EmptyState className="mt-16" icon={Building2} title={t("institutions.notFound")} />;
  }
  if (q.isError) return <ErrorState className="mt-16" error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data;
  if (!p) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-6 sm:px-6">
        <Skeleton className="h-44 rounded-[28px]" />
        <Skeleton className="h-28 rounded-[28px]" />
      </div>
    );
  }
  const s = p.stats;
  const few = s.n < KPI_MIN_N; // same threshold the API uses to withhold the medians
  const contacts = [
    p.publicPhone && { icon: <Phone className="size-4" aria-hidden="true" />, label: p.publicPhone, href: `tel:${p.publicPhone.replace(/\s/g, "")}` },
    p.emergencyPhone && { icon: <Siren className="size-4" aria-hidden="true" />, label: p.emergencyPhone, href: `tel:${p.emergencyPhone.replace(/\s/g, "")}` },
    p.publicEmail && { icon: <Mail className="size-4" aria-hidden="true" />, label: p.publicEmail, href: `mailto:${p.publicEmail}` },
    p.websiteUrl && { icon: <Globe className="size-4" aria-hidden="true" />, label: p.websiteUrl.replace(/^https?:\/\//, ""), href: p.websiteUrl },
    p.address && { icon: <MapPin className="size-4" aria-hidden="true" />, label: p.address },
    p.workingHours && { icon: <Clock className="size-4" aria-hidden="true" />, label: p.workingHours },
  ].filter(Boolean) as { icon: ReactNode; label: string; href?: string }[];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${p.name} · MojGrad.ba`}</title>
      <section className="surface-card relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[image:var(--gradient-brand)] opacity-20" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <Monogram name={p.name} className="size-20 text-h2" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption font-bold text-ink-600 uppercase">{t(`home.institutionTypes.${p.type}`)}</span>
              {p.verification === "SIMULATED" && <SimulationBadge />}
              {p.isCoordinator && <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-caption font-bold text-brand-700">{t("institutions.coordinator")}</span>}
            </div>
            <h1 className="mt-1 text-h1 text-ink-900">{p.name}</h1>
            <Link to={`/${p.city.slug}`} className="mt-1 inline-flex items-center gap-1 text-body-sm font-semibold text-ink-700 hover:underline">
              <MapPin className="size-4 text-brand-600" aria-hidden="true" /> {p.city.name}
            </Link>
          </div>
        </div>
        {p.description && <p className="relative mt-5 max-w-3xl text-body text-ink-700">{p.description}</p>}
      </section>

      <h2 className="mt-8 text-h2 text-ink-900">{t("institutions.performance")}</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users className="size-4" aria-hidden="true" />} label={t("institutions.stats.open")} value={formatNumber(s.assignedOpen)} />
        <Stat icon={<TrendingUp className="size-4" aria-hidden="true" />} label={t("institutions.stats.resolved")} value={formatNumber(s.resolvedTotal)} />
        <Stat
          icon={<Timer className="size-4" aria-hidden="true" />}
          label={t("institutions.stats.firstResponse")}
          value={s.medianFirstResponseHours === null ? "—" : formatDurationHours(s.medianFirstResponseHours)}
          note={few ? t("institutions.stats.tooFew") : t("institutions.stats.basedOn", { n: s.n })}
        />
        <Stat
          icon={<Clock className="size-4" aria-hidden="true" />}
          label={t("institutions.stats.resolution")}
          value={s.medianResolutionHours === null ? "—" : formatDurationHours(s.medianResolutionHours)}
          note={s.reopenRate === null ? t("institutions.stats.tooFew") : t("institutions.stats.reopen", { rate: formatPercent(s.reopenRate) })}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="surface-card p-6">
          <h2 className="text-h3 text-ink-900">{t("institutions.categories")}</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {p.categories.map((c) => (
              <li key={c.id} className="inline-flex items-center gap-2 rounded-full bg-ink-50 py-1 pr-3 pl-1 text-body-sm font-semibold text-ink-800">
                <CategoryGlyph iconKey={c.iconKey} group={c.group} size="xs" className="rounded-full" /> {c.name}
              </li>
            ))}
          </ul>
          <h2 className="mt-6 text-h3 text-ink-900">{t("institutions.jurisdiction")}</h2>
          <p className="mt-3 flex flex-wrap gap-2">
            {p.jurisdiction.length === 0 ? (
              <span className="rounded-full bg-brand-50 px-3 py-1 text-body-sm font-semibold text-brand-700">{t("institutions.wholeCity", { city: p.city.name })}</span>
            ) : (
              p.jurisdiction.map((u) => (
                <span key={u.id} className="rounded-full bg-ink-50 px-3 py-1 text-body-sm font-semibold text-ink-800">
                  {u.name}
                </span>
              ))
            )}
          </p>
        </section>
        <section className="surface-card p-6">
          <h2 className="text-h3 text-ink-900">{t("institutions.departments")}</h2>
          <ul className="mt-4 space-y-2">
            {p.departments.map((d) => (
              <li key={d.id} className="rounded-2xl bg-ink-50 px-4 py-3">
                <span className="block text-body-sm font-bold text-ink-900">{d.name}</span>
                {d.description && <span className="block text-caption text-ink-600">{d.description}</span>}
              </li>
            ))}
          </ul>
          <h2 className="mt-6 text-h3 text-ink-900">{t("institutions.contact")}</h2>
          {contacts.length === 0 ? (
            <p className="mt-3 text-body-sm text-ink-600">{t("institutions.noContacts")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {contacts.map((c) => (
                <li key={c.label} className="flex items-center gap-2 text-body-sm font-semibold text-ink-800">
                  <span className="text-brand-600">{c.icon}</span>
                  {c.href ? (
                    <a href={c.href} className="hover:underline" rel="noopener noreferrer">
                      {c.label}
                    </a>
                  ) : (
                    c.label
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <InstitutionAnnouncements slug={slug} />
    </div>
  );
}
