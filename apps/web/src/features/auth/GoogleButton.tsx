import { useTranslation } from "react-i18next";
import { usePlatformMeta, usePlatformMetaLoaded } from "@/features/meta/meta";
import { buildUrl } from "@/lib/api/client";

/**
 * "Nastavi s Google-om" plus an "ili" divider, shown only when the API has a Google client configured.
 * A plain link: sign-in is a full-page trip to Google and back (docs/SECURITY.md §3.7).
 * Development builds say why the button is missing instead: no Google client in `.env`, or an address other
 * than localhost (Google allows plain http only on localhost and no raw IP addresses; README, SECURITY §4).
 */
export function GoogleSignIn({ next }: { next: string | null }) {
  const { t } = useTranslation();
  const { googleSignIn } = usePlatformMeta();
  const loaded = usePlatformMetaLoaded();
  if (import.meta.env.DEV && loaded) {
    const hint = !googleSignIn
      ? t("auth.google.dev.notConfigured")
      : window.location.hostname !== "localhost"
        ? t("auth.google.dev.localhostOnly")
        : null;
    if (hint) {
      return (
        <p role="note" className="mb-6 rounded-2xl border border-dashed border-ink-300 p-4 text-body-sm text-ink-700 wrap-anywhere">
          {hint}
        </p>
      );
    }
  }
  if (!googleSignIn) return null;
  return (
    <div className="mb-6">
      {/* Neutral, per Google's branding rules: white surface, grey outline, the mark, plain text. */}
      <a
        href={buildUrl("/auth/google/start", next ? { next } : undefined)}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-ink-300 bg-white px-5 text-body font-semibold text-ink-900 shadow-xs transition-colors outline-none hover:bg-ink-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        {/* Google's own "G" in its brand colours, as a file: brand colours are not palette tokens. */}
        <img src="/brand/google-g.svg" alt="" className="size-5 shrink-0" />
        {t("auth.google.button")}
      </a>
      <div className="mt-6 flex items-center gap-3 text-caption font-semibold text-ink-600" aria-hidden="true">
        <span className="h-px flex-1 bg-ink-200" />
        {t("auth.google.or")}
        <span className="h-px flex-1 bg-ink-200" />
      </div>
    </div>
  );
}
