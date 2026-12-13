// What a push says (Phase 14.6, ADR 028): a short Bosnian title and text, the in-app path a tap opens, and
// a tag that collapses pushes about the same thing on the device and at the push service. The wording
// follows the in-app texts (apps/web/src/i18n/bs.ts `status`, `notifications.types`; areas/air.ts).
// Report titles are public already; nothing else about other people goes into a push.
import type { AqiCategory, NotificationType, ReportStatus } from "@mojgrad/shared";

export interface PushMessage {
  title: string;
  body: string;
  /** A same-origin app path; the service worker opens nothing else. */
  path: string;
  /** Collapses pushes about the same report, task or alert. */
  tag: string;
}

const STATUS_LABEL: Record<ReportStatus, string> = {
  SUBMITTED: "Zaprimljeno",
  UNDER_REVIEW: "U razmatranju",
  VERIFIED: "Potvrđeno",
  PLANNED: "Planirano",
  IN_PROGRESS: "Radovi u toku",
  RESOLVED: "Riješeno",
  REJECTED: "Odbijeno",
  DUPLICATE: "Duplikat",
  REOPENED: "Ponovo otvoreno",
};

const UUID = /^[0-9a-f-]{36}$/i;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const str = (v: unknown) => (typeof v === "string" ? v : null);

export interface NotificationForPush {
  type: NotificationType;
  data: Record<string, unknown>;
  report: { number: number; title: string } | null;
  institutionName: string | null;
}

/** The push for an in-app notification of a push kind (pushKindOf), or null when its data is incomplete. */
export function notificationMessage(n: NotificationForPush): PushMessage | null {
  const number = n.report?.number ?? (typeof n.data.reportNumber === "number" ? n.data.reportNumber : null);
  const title = n.report?.title ?? str(n.data.title);
  if (number === null || title === null) return null;
  const subject = clip(`#${number} ${title}`, 140);
  const taskId = str(n.data.taskId);
  switch (n.type) {
    case "REPORT_STATUS_CHANGED": {
      const to = str(n.data.toStatus) as ReportStatus | null;
      const label = to && to in STATUS_LABEL ? STATUS_LABEL[to] : null;
      return { title: label ? `Prijava je sada: ${label}` : "Status prijave je promijenjen", body: subject, path: `/prijave/${number}#tok`, tag: `prijava-${number}` };
    }
    case "REPORT_OFFICIAL_RESPONSE":
      return {
        title: n.institutionName ? clip(`${n.institutionName}: službeni odgovor`, 90) : "Službeni odgovor na prijavu",
        body: subject,
        path: `/prijave/${number}#komentari`,
        tag: `prijava-${number}`,
      };
    case "WORK_TASK_ASSIGNED":
    case "WORK_TASK_RETURNED":
      if (!taskId || !UUID.test(taskId)) return null;
      return {
        title: n.type === "WORK_TASK_ASSIGNED" ? "Novi terenski zadatak" : "Zadatak je vraćen na doradu",
        body: subject,
        path: `/zadaci/${taskId}`,
        tag: `zadatak-${taskId}`,
      };
    case "WORK_TASK_SUBMITTED":
      if (!taskId || !UUID.test(taskId)) return null;
      return { title: "Posao čeka tvoj pregled", body: subject, path: `/radni-prostor/radnici?prijava=${number}`, tag: `pregled-${taskId}` };
    default:
      return null;
  }
}

export function announcementMessage(a: { id: string; title: string; institutionName: string; citySlug: string }): PushMessage {
  return {
    title: clip(`Novo obavještenje: ${a.institutionName}`, 90),
    body: clip(a.title, 160),
    path: `/${a.citySlug}/oglasna-ploca`,
    tag: `obavjestenje-${a.id}`,
  };
}

const AIR_LABEL: Partial<Record<AqiCategory, string>> = { unhealthy: "nezdrav", very_unhealthy: "vrlo nezdrav", hazardous: "opasan" };
const AIR_ADVICE: Partial<Record<AqiCategory, string>> = {
  unhealthy: "Neki ljudi mogu osjetiti zdravstvene posljedice, a osjetljive grupe ozbiljnije.",
  very_unhealthy: "Zdravstveno upozorenje: rizik od zdravstvenih posljedica povećan je za sve.",
  hazardous: "Upozorenje o vanrednom stanju: svi će vjerovatnije osjetiti zdravstvene posljedice.",
};

/** The air alert: the city in the locative („u Sarajevu", stored forms, never concatenated endings). */
export function airMessage(a: { citySlug: string; cityLocative: string; aqi: number; category: AqiCategory; station: string }): PushMessage {
  return {
    title: `Zrak u ${a.cityLocative} je ${AIR_LABEL[a.category] ?? "nezdrav"}`,
    body: clip(`Indeks ${a.aqi} (${a.station}). ${AIR_ADVICE[a.category] ?? ""}`.trim(), 180),
    path: `/${a.citySlug}/zrak`,
    tag: `zrak-${a.citySlug}`,
  };
}

const plural = new Intl.PluralRules("bs");

/** The morning summary for staff: how many of their institutions' open reports are past the expected date. */
export function overdueMessage(a: { count: number; institutions: number; citySlug: string | null }): PushMessage {
  const form = plural.select(a.count);
  const whose = a.institutions > 1 ? "tvojih institucija" : "tvoje institucije";
  const body =
    form === "one" ? `${a.count} prijava ${whose} kasni s rješavanjem.` : form === "few" ? `${a.count} prijave ${whose} kasne s rješavanjem.` : `${a.count} prijava ${whose} kasni s rješavanjem.`;
  const query = a.citySlug ? `?${new URLSearchParams({ grad: a.citySlug, dodjela: "my_institution", kasni: "1", sort: "due" })}` : "";
  return { title: "Jutarnji pregled: prijave koje kasne", body, path: a.citySlug ? `/radni-prostor/prijave${query}` : "/radni-prostor", tag: "kasne-prijave" };
}

export const TEST_MESSAGE: PushMessage = {
  title: "Probno obavještenje",
  body: "Obavještenja na ovom uređaju rade.",
  path: "/postavke#obavjestenja",
  tag: "probno",
};
