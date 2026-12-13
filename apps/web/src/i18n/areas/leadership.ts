// Bosnian strings for the city overview of city and municipal leadership (Phase 14.5, ADR 027).
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "leadership.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const leadership = {
  title: "Pregled grada",
  // Staff open the same overview as their „Uvid" tab (Phase 15.2).
  insightTitle: "Uvid",
  insightLead: "Stanje prijava u gradu i po općinama, izračunato iz prijava građana. Uvid je samo za čitanje; prijave obrađuješ u redu prijava.",
  lead: "Stanje prijava i kako institucije odgovaraju, izračunato iz prijava građana. Pregled je samo za čitanje; o prijavama odlučuju institucije u svom radnom prostoru.",
  filters: { city: "Grad", unit: "Općina", wholeCity: "Cijeli grad" },
  now: "Sada",
  inPeriod: "U odabranom periodu",
  kpi: {
    open: "Otvoreno",
    overdue: "Kasni",
    unassigned: "Čeka dodjelu",
    created: "Prijavljeno",
    resolved: "Riješeno",
    firstResponse: "Prvi odgovor",
    resolution: "Rješavanje",
    reopen: "Ponovo otvoreno",
    satisfaction: "Građani potvrdili",
  },
  hints: {
    open: "Još nisu riješene ni zatvorene",
    overdue: "Prošao im je procijenjeni rok",
    unassigned: "Bez odgovorne institucije",
    medianOf_one: "Medijan od {{count}} prijave",
    medianOf_few: "Medijan od {{count}} prijave",
    medianOf_other: "Medijan od {{count}} prijava",
    notEnough: "Premalo podataka ({{count}} od potrebnih {{min}})",
    reopen: "{{reopened}} od {{resolutions}} rješenja",
    satisfaction: "{{confirmed}} od {{answers}} odgovora",
  },
  trendTitle: "Prijavljeno i riješeno",
  institutions: {
    title: "Institucije",
    lead: "Prijave koje su sada dodijeljene instituciji. Poredano po nazivu, ne po učinku.",
    name: "Institucija",
    open: "Otvoreno",
    overdue: "Kasni",
    resolved: "Riješeno u periodu",
    median: "Medijan rješavanja",
    notEnough: "premalo podataka",
    empty: "Grad još nema aktivnih institucija.",
  },
  areas: {
    title: "Po područjima",
    leadCity: "Prijavljeno u periodu i otvoreno sada, po područjima grada.",
    leadUnit: "Prijavljeno u periodu i otvoreno sada, po područjima općine {{unit}}.",
    created: "prijavljeno",
    open: "otvoreno",
    noneCity: "Bez područja",
    noneUnit: "Bez mjesne zajednice",
    empty: "Nema prijava po područjima.",
    map: "Prijave po području na mapi",
  },
  categories: { title: "Najčešće kategorije", empty: "U ovom periodu nema prijava." },
  initiatives: {
    title: "Inicijative s podrškom institucija",
    empty: "Još nijedna inicijativa građana nema podršku institucije.",
    endorsedBy: "Podržava: {{institution}}",
  },
  methodology: {
    title: "Kako računamo",
    items: {
      scope: "Brojimo vidljive prijave grada; kad je odabrana općina, i prijave u njenim mjesnim zajednicama.",
      overdue: "Kasni: otvorena prijava kojoj je prošao procijenjeni rok rješavanja.",
      firstResponse: "Prvi odgovor: vrijeme od prijave do prve reakcije institucije (status ili službeni odgovor), za prijave na koje je prvi put odgovoreno u periodu.",
      resolution: "Rješavanje: vrijeme od prijave do rješenja, za prijave riješene u periodu.",
      reopen: "Ponovo otvoreno: od rješenja zabilježenih u periodu, koliko ih je kasnije ponovo otvoreno.",
      satisfaction: "Građani potvrdili: od odgovora na „Je li riješeno?“ datih u periodu, koliko ih kaže da jeste.",
      minN: "Medijane i udjele prikazujemo tek od {{min}} prijava ili odgovora; ispod toga piše koliko ih je.",
      institutions: "Institucije: prijave koje su im sada dodijeljene; riješena prijava ostaje instituciji koja ju je riješila.",
    },
  },
} as const;

addStrings({ leadership });
