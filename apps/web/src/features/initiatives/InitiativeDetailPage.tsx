import type { InitiativeDetail } from "@mojgrad/shared";
import { LIMITS } from "@mojgrad/shared";
import { BadgeCheck, CalendarClock, ChevronRight, HandHeart, Info, MapPin, Megaphone, PenLine, Share2, Target, Users } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { toast } from "@/lib/toast";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { usePlatformMeta } from "@/features/meta/meta";
import { FlagDialog } from "@/features/moderation/FlagDialog";
import { useSession } from "@/features/session/session";
import { isApiError } from "@/lib/api/client";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CATEGORY_ICONS, DemoChip, InitiativeCategoryChip, InitiativeStatusPill, initiativeWhen } from "./initiative-ui";
import { useEndorseInitiative, useInitiative, useInitiativeEngagement, usePostInitiativeUpdate, useUpdateInitiative } from "./initiatives-api";
import "@/i18n/areas/initiatives";

const MiniMap = lazy(() => import("@/components/map/MiniMap").then((m) => ({ default: m.MiniMap })));

const errorText = (err: unknown, fallback: string) => (isApiError(err) && err.detail ? err.detail : fallback);

function Photos({ i }: { i: InitiativeDetail }) {
  const [first, ...rest] = i.images;
  if (!first) {
    const Icon = CATEGORY_ICONS[i.category];
    return (
      <div className="flex aspect-[5/2] items-center justify-center rounded-[28px] bg-linear-to-br from-brand-50 via-iris-50 to-aqua-50 sm:aspect-[3/1]" aria-hidden="true">
        <span className="flex size-20 items-center justify-center rounded-[28px] bg-white/85 text-brand-700 shadow-card">
          <Icon className="size-10" />
        </span>
      </div>
    );
  }
  return (
    <div className={cn("grid gap-2", rest.length ? "grid-cols-[2fr_1fr]" : "grid-cols-1")}>
      {[first, ...rest.slice(0, 2)].map((img, n) => (
        <img
          key={img.id}
          src={img.urls["800"] ?? img.urls["400"]}
          srcSet={(["400", "800", "1600"] as const)
            .filter((w) => img.urls[w])
            .map((w) => `${img.urls[w]} ${w}w`)
            .join(", ")}
          sizes={n === 0 ? "(min-width: 1024px) 560px, 66vw" : "(min-width: 1024px) 280px, 33vw"}
          loading={n === 0 ? "eager" : "lazy"}
          fetchPriority={n === 0 ? "high" : "auto"}
          decoding="async"
          alt={img.alt}
          className={cn("w-full rounded-[24px] bg-ink-100 object-cover", n === 0 ? "row-span-2 aspect-[4/3] h-full" : "aspect-[4/3]")}
          style={{ backgroundImage: `url(${img.placeholder})`, backgroundSize: "cover" }}
        />
      ))}
    </div>
  );
}

/** One dt/dd group, a direct child of the <dl> (axe definition-list): the icon sits inside the dt. */
function Fact({ icon: Icon, label, children, className }: { icon: typeof CalendarClock; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative min-h-10 min-w-0 pl-13", className)}>
      <dt className="text-overline text-ink-600 uppercase">
        <span className="absolute top-0 left-0 flex size-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-700" aria-hidden="true">
          <Icon className="size-5" />
        </span>
        {label}
      </dt>
      <dd className="mt-0.5 text-body font-semibold text-ink-900 wrap-anywhere">{children}</dd>
    </div>
  );
}

function EngagementPanel({ i }: { i: InitiativeDetail }) {
  const { t } = useTranslation();
  const { user, isInstitutionAccount } = useSession();
  const { mailEnabled } = usePlatformMeta();
  const support = useInitiativeEngagement(i.id, "support");
  const join = useInitiativeEngagement(i.id, "participation");
  const active = i.status === "OPEN" || i.status === "SCHEDULED";
  const isOrganizer = i.organizer.kind === "user" && i.organizer.id === user?.id;
  const needsVerify = !!user && mailEnabled && !user.emailVerified;
  const reason = !active
    ? t("initiatives.closedNote")
    : !user
      ? t("initiatives.signInToEngage")
      : isOrganizer
        ? t("initiatives.ownInitiative")
        : isInstitutionAccount
          ? t("initiatives.institutionAccount")
          : needsVerify
            ? t("initiatives.verifyToEngage")
            : null;
  // An institution's account takes no part as a citizen (ADR 029); the API refuses it too.
  const canEngage = active && !!user && !isOrganizer && !isInstitutionAccount && !needsVerify && i.contentState === "VISIBLE";
  const onError = (err: unknown) => toast.error(errorText(err, t("initiatives.engageFailed")));
  // basis-36 + wrap: side by side from about 360 px, stacked below (at 320 px they overflowed side by side).
  const toggle = "h-12 grow basis-36 justify-center aria-pressed:bg-brand-100 aria-pressed:text-brand-800 aria-pressed:shadow-[0_0_0_2px_var(--color-brand-500)]";

  return (
    <section className="surface-card p-5" aria-labelledby="engage-title">
      <h2 id="engage-title" className="sr-only">
        {t("initiatives.support")}
      </h2>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-brand-50 p-3">
          <dt className="flex items-center gap-1.5 text-caption font-bold text-brand-800">
            <HandHeart className="size-4" aria-hidden="true" /> {t("initiatives.support")}
          </dt>
          <dd className="mt-1 text-body font-bold text-ink-900">{t("initiatives.supporters", { count: i.supportCount })}</dd>
        </div>
        <div className="rounded-2xl bg-iris-50 p-3">
          <dt className="flex items-center gap-1.5 text-caption font-bold text-iris-800">
            <Users className="size-4" aria-hidden="true" /> {t("initiatives.join")}
          </dt>
          <dd className="mt-1 text-body font-bold text-ink-900">{t("initiatives.participants", { count: i.participantCount })}</dd>
        </div>
      </dl>
      {canEngage && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className={toggle}
            aria-pressed={!!i.viewer?.supported}
            disabled={support.isPending}
            onClick={() => support.mutate(!i.viewer?.supported, { onError })}
          >
            <HandHeart aria-hidden="true" />
            {t("initiatives.support")}
          </Button>
          <Button
            variant="secondary"
            className={toggle}
            aria-pressed={!!i.viewer?.participating}
            disabled={join.isPending}
            onClick={() => join.mutate(!i.viewer?.participating, { onError })}
          >
            <Users aria-hidden="true" />
            {t("initiatives.join")}
          </Button>
        </div>
      )}
      {reason && <p className="mt-3 text-body-sm font-semibold text-ink-700">{reason}</p>}
      {!user && active && (
        <Button asChild variant="link" className="mt-1">
          <Link to={`/prijavi-se?next=${encodeURIComponent(`/inicijative/${i.id}`)}`}>{t("nav.signIn")}</Link>
        </Button>
      )}
      <p className="mt-3 text-caption text-ink-600">{t("initiatives.participantsPrivacy")}</p>
    </section>
  );
}

function EndorsementBlock({ i }: { i: InitiativeDetail }) {
  const { t } = useTranslation();
  const e = i.endorsement;
  return (
    <section className={cn("rounded-3xl p-5 ring-1", e ? "bg-success-tint ring-success/20" : "bg-cream-100 ring-cream-300")}>
      {e ? (
        <>
          <p className="flex items-start gap-2 text-body font-bold text-success-fg">
            <BadgeCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            {t("initiatives.endorsedBy", { institution: e.institution.name })}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-ink-700">
            <time dateTime={e.endorsedAt}>{formatDate(e.endorsedAt)}</time>
            {e.institution.verification === "SIMULATED" && <SimulationBadge />}
          </p>
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 text-body font-bold text-ink-900">
            <Info className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
            {t("initiatives.notEndorsed")}
          </p>
          <p className="mt-1 text-body-sm text-ink-700">{t("initiatives.notEndorsedHint")}</p>
        </>
      )}
    </section>
  );
}

function OrganizerPanel({ i }: { i: InitiativeDetail }) {
  const { t } = useTranslation();
  const update = useUpdateInitiative(i.id);
  const post = usePostInitiativeUpdate(i.id);
  const [body, setBody] = useState("");
  const [important, setImportant] = useState(false);
  const changeStatus = (status: "SCHEDULED" | "COMPLETED" | "CANCELLED") =>
    update.mutateAsync({ status, expectedStatus: i.status }).then(
      () => toast.success(t("initiatives.manage.statusChanged")),
      (err: unknown) => toast.error(errorText(err, t("forms.genericError"))),
    );

  return (
    <section className="surface-card space-y-5 p-5" aria-labelledby="manage-title">
      <h2 id="manage-title" className="text-h3 text-ink-900">
        {t("initiatives.manage.title")}
      </h2>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link to={`/inicijative/${i.id}/uredi`}>
            <PenLine aria-hidden="true" />
            {t("initiatives.manage.edit")}
          </Link>
        </Button>
        {i.status === "OPEN" && i.eventStartAt && (
          <Button variant="secondary" size="sm" loading={update.isPending} onClick={() => void changeStatus("SCHEDULED")}>
            <CalendarClock aria-hidden="true" />
            {t("initiatives.manage.schedule")}
          </Button>
        )}
        {i.status === "SCHEDULED" && (
          <ConfirmDialog
            trigger={
              <Button variant="secondary" size="sm">
                <BadgeCheck aria-hidden="true" />
                {t("initiatives.manage.complete")}
              </Button>
            }
            title={t("initiatives.manage.completeTitle")}
            description={t("initiatives.manage.completeText")}
            confirmLabel={t("initiatives.manage.complete")}
            onConfirm={() => changeStatus("COMPLETED")}
          />
        )}
        <ConfirmDialog
          trigger={
            <Button variant="tertiary" size="sm" className="text-danger-fg">
              {t("initiatives.manage.cancel")}
            </Button>
          }
          title={t("initiatives.manage.cancelTitle")}
          description={t("initiatives.manage.cancelText")}
          confirmLabel={t("initiatives.manage.cancel")}
          variant="danger"
          onConfirm={() => changeStatus("CANCELLED")}
        />
      </div>
      {i.status === "OPEN" && !i.eventStartAt && <p className="text-caption text-ink-600">{t("initiatives.manage.scheduleNeedsDate")}</p>}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim().length < LIMITS.initiativeUpdate.min) return;
          post.mutate(
            { body: body.trim(), isImportant: important },
            {
              onSuccess: () => {
                setBody("");
                setImportant(false);
                toast.success(t("initiatives.post.posted"));
              },
              onError: (err) => toast.error(errorText(err, t("forms.genericError"))),
            },
          );
        }}
      >
        <label htmlFor="initiative-post" className="text-body-sm font-bold text-ink-900">
          {t("initiatives.post.label")}
        </label>
        <Textarea
          id="initiative-post"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={LIMITS.initiativeUpdate.max}
          placeholder={t("initiatives.post.placeholder")}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body-sm font-semibold text-ink-800">
          <Checkbox checked={important} onCheckedChange={(v) => setImportant(v === true)} />
          {t("initiatives.post.important")}
        </label>
        <Button type="submit" size="sm" loading={post.isPending} disabled={body.trim().length < LIMITS.initiativeUpdate.min}>
          <Megaphone aria-hidden="true" />
          {t("initiatives.post.submit")}
        </Button>
      </form>

      <div>
        <h3 className="text-body-sm font-bold text-ink-900">
          {t("initiatives.participantsList.title")} ({i.participants?.length ?? 0})
        </h3>
        {i.participants?.length ? (
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-body-sm text-ink-800">
            {i.participants.map((p, n) => (
              <li key={`${p.displayName}-${n}`} className="flex justify-between gap-3 rounded-xl px-2 py-1.5 odd:bg-ink-50">
                <span className="wrap-anywhere">{p.displayName}</span>
                <time dateTime={p.joinedAt} className="shrink-0 text-ink-600">
                  {formatDate(p.joinedAt)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-body-sm text-ink-600">{t("initiatives.participantsList.empty")}</p>
        )}
      </div>
    </section>
  );
}

/** Institutions the viewer can endorse with. The one that already endorses it is left out: picking it again would change nothing. */
function endorseOptions(i: InitiativeDetail) {
  return i.permissions.endorse ? i.endorsableInstitutions.filter((x) => x.slug !== i.endorsement?.institution.slug) : [];
}

function EndorsePanel({ i }: { i: InitiativeDetail }) {
  const { t } = useTranslation();
  const endorse = useEndorseInitiative(i.id);
  const options = endorseOptions(i);
  const [picked, setPicked] = useState("");
  const institutionId = options.some((x) => x.id === picked) ? picked : (options[0]?.id ?? "");
  const canEndorse = options.length > 0;
  return (
    <section className="surface-card space-y-3 p-5" aria-labelledby="endorse-title">
      <h2 id="endorse-title" className="text-h3 text-ink-900">
        {t("initiatives.endorse.title")}
      </h2>
      {!canEndorse && i.endorsement && (
        <p className="text-body-sm text-ink-700">{t("initiatives.endorse.given", { institution: i.endorsement.institution.name })}</p>
      )}
      {canEndorse && (
        <>
          <p className="text-body-sm text-ink-700">{t("initiatives.endorse.lead")}</p>
          <label htmlFor="endorse-institution" className="text-body-sm font-bold text-ink-900">
            {t("initiatives.endorse.institution")}
          </label>
          <select
            id="endorse-institution"
            value={institutionId}
            onChange={(e) => setPicked(e.target.value)}
            className={cn(fieldControlClasses, "h-12 w-full rounded-2xl px-4 text-body-sm font-semibold")}
          >
            {options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {canEndorse && (
          <Button
            size="sm"
            loading={endorse.isPending && endorse.variables !== null}
            disabled={!institutionId}
            onClick={() =>
              endorse.mutate(institutionId, {
                onSuccess: () => toast.success(t("initiatives.endorse.done")),
                onError: (err) => toast.error(errorText(err, t("forms.genericError"))),
              })
            }
          >
            <BadgeCheck aria-hidden="true" />
            {t("initiatives.endorse.submit")}
          </Button>
        )}
        {i.permissions.withdrawEndorsement && (
          <Button
            variant="tertiary"
            size="sm"
            loading={endorse.isPending && endorse.variables === null}
            onClick={() =>
              endorse.mutate(null, {
                onSuccess: () => toast.success(t("initiatives.endorse.withdrawn")),
                onError: (err) => toast.error(errorText(err, t("forms.genericError"))),
              })
            }
          >
            {t("initiatives.endorse.withdraw")}
          </Button>
        )}
      </div>
    </section>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const query = useInitiative(id);
  const { demoMode } = usePlatformMeta();

  if (query.isError && isApiError(query.error) && (query.error.status === 404 || query.error.status === 400)) {
    return <EmptyState className="mt-16" icon={HandHeart} title={t("initiatives.notFound")} description={t("initiatives.notFoundText")} />;
  }
  if (query.isError) return <ErrorState className="mt-16" error={query.error} onRetry={() => void query.refetch()} />;
  const i = query.data;
  if (!i) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-6 sm:px-6">
        <Skeleton className="aspect-[3/1] rounded-[28px]" />
        <Skeleton className="h-10 w-3/4 rounded-xl" />
        <Skeleton className="h-24 rounded-3xl" />
      </div>
    );
  }

  const share = async () => {
    const url = `${window.location.origin}/inicijative/${i.id}`;
    try {
      if (navigator.share) await navigator.share({ title: i.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(t("initiatives.linkCopied"));
      }
    } catch {
      // user cancelled the share sheet
    }
  };
  const when = initiativeWhen(i);
  const organizer = i.organizer.kind === "user" ? i.organizer.displayName : t("initiatives.formerUser");
  const showEndorsePanel = endorseOptions(i).length > 0 || i.permissions.withdrawEndorsement;
  // The organiser's and staff panels make the column taller than the screen: sticky would hide its end.
  const shortAside = !i.permissions.manage && !showEndorsePanel;

  return (
    <article className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${i.title} · MojGrad.ba`}</title>
      <nav aria-label="Putanja" className="mb-4 flex items-center gap-1.5 text-body-sm font-semibold text-ink-600">
        <Link to={`/${i.city.slug}/inicijative`} className="rounded-sm hover:text-ink-900 hover:underline">
          {i.city.name}
        </Link>
        <ChevronRight className="size-4" aria-hidden="true" />
        <span className="text-ink-900">{t("nav.initiatives")}</span>
      </nav>

      {i.contentState === "HIDDEN" && (
        <p className="mb-4 rounded-2xl bg-warning-tint px-4 py-3 text-body-sm font-semibold text-warning-fg">{t("initiatives.hidden", { reason: i.hiddenReason ?? "" })}</p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Photos i={i} />
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <InitiativeStatusPill status={i.status} />
              <InitiativeCategoryChip category={i.category} />
              {i.isDemo && demoMode && <DemoChip />}
            </div>
            <h1 className="mt-3 text-h1 text-ink-900">{i.title}</h1>
            <p className="mt-2 text-body-sm text-ink-600">
              {t("initiatives.organizedBy", { name: organizer })} · <time dateTime={i.createdAt}>{formatRelative(i.createdAt)}</time>
            </p>
          </header>

          <section className="surface-card space-y-5 p-6">
            <p className="text-body-lg whitespace-pre-line text-ink-800">{i.description}</p>
            <dl className="grid gap-4 border-t border-ink-100 pt-5 sm:grid-cols-2">
              <Fact icon={Target} label={t("initiatives.goal")} className="sm:col-span-2">
                {i.goal}
              </Fact>
              <Fact icon={CalendarClock} label={t("initiatives.when")}>
                {when ?? t("initiatives.noDate")}
              </Fact>
              <Fact icon={MapPin} label={t("initiatives.where")}>
                {i.addressText ?? (i.latitude !== null ? i.city.name : t("initiatives.noPlace"))}
              </Fact>
            </dl>
            {i.latitude !== null && i.longitude !== null && (
              <Suspense fallback={<Skeleton className="h-56 rounded-[22px]" />}>
                <MiniMap lat={i.latitude} lng={i.longitude} label={i.addressText ?? i.title} className="h-56" />
              </Suspense>
            )}
          </section>

          <section id="novosti" aria-labelledby="updates-title" className="scroll-mt-24">
            <h2 id="updates-title" className="text-h2 text-ink-900">
              {t("initiatives.updates")}
            </h2>
            {i.updates.length === 0 ? (
              <p className="mt-3 text-body text-ink-600">{t("initiatives.noUpdates")}</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {i.updates.map((u) => (
                  <li key={u.id} className={cn("surface-card p-5", u.isImportant && "ring-2 ring-brand-300")}>
                    <p className="flex flex-wrap items-center gap-2 text-caption font-semibold text-ink-600">
                      {u.isImportant && (
                        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-brand-100 px-2 font-bold text-brand-800">
                          <Megaphone className="size-3.5" aria-hidden="true" /> {t("initiatives.important")}
                        </span>
                      )}
                      <time dateTime={u.createdAt}>{formatRelative(u.createdAt)}</time>
                    </p>
                    <p className="mt-2 text-body whitespace-pre-line text-ink-800 wrap-anywhere">{u.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className={cn("min-w-0 space-y-4", shortAside && "lg:sticky lg:top-[calc(var(--app-header-h)+1rem)]")}>
          <EngagementPanel i={i} />
          <EndorsementBlock i={i} />
          {i.permissions.manage && <OrganizerPanel i={i} />}
          {showEndorsePanel && <EndorsePanel i={i} />}
          <div className="flex flex-wrap gap-2">
            <Button variant="tertiary" size="sm" onClick={() => void share()}>
              <Share2 aria-hidden="true" />
              {t("initiatives.share")}
            </Button>
            {i.permissions.flag && <FlagDialog targetType="initiative" targetId={i.id} />}
          </div>
          {i.isDemo && demoMode && <p className="px-2 text-caption text-ink-600">{t("initiatives.demoNote")}</p>}
        </aside>
      </div>
    </article>
  );
}
