// Bosnian strings for the moderation queue.
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "moderation.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const moderation = {
  title: "Moderacija",
  lead: "Prijave neprikladnog sadržaja. Lični podaci imaju prednost. Sakrivanje se uvijek obrazlaže i bilježi.",
  all: "Sve",
  empty: "Nema otvorenih prijava sadržaja.",
  types: { report: "Prijava", comment: "Komentar", image: "Fotografija", initiative: "Inicijativa", user: "Korisnik" },
  reports_one: "{{count}} prijava sadržaja",
  reports_few: "{{count}} prijave sadržaja",
  reports_other: "{{count}} prijava sadržaja",
  isHidden: "Sakriveno",
  open: "Otvori",
  noDetails: "bez dodatnog objašnjenja",
  candidate: "Moguća izvorna prijava:",
  note: "Obrazloženje",
  notePlaceholder: "Obrazloženje (vidljivo autoru kod sakrivanja)",
  hide: "Sakrij",
  restore: "Vrati",
  dismiss: "Odbaci prijavu sadržaja",
  handled: "Označi kao riješeno",
  hidden: "Sadržaj je sakriven, a autor je obaviješten.",
  restored: "Sadržaj je ponovo vidljiv.",
  resolved: "Prijava sadržaja je zatvorena.",
} as const;

addStrings({ moderation });
