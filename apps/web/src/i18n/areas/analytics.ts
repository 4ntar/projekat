// Bosnian strings for the analytics page and the map's area view.
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "analytics.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const analytics = {
  title: "Grad u brojkama",
  lead: "Javni pokazatelji za {{city}}. Svaka brojka ima jasnu definiciju i broj prijava na kojem se zasniva.",
  ranges: { "7d": "7 dana", "30d": "30 dana", "90d": "90 dana", "365d": "Godina" },
  rangeLabel: "Period",
  kpi: {
    reported: "Prijavljeno",
    resolved: "Riješeno",
    rate: "Stopa rješavanja",
    median: "Medijan rješavanja",
    active: "Aktivno sada",
    inProgress: "U rješavanju",
  },
  vsPrevious: "u odnosu na prethodni period",
  noComparison: "Premalo podataka za poređenje",
  rateDetail: "{{resolved}} od {{valid}} validnih prijava",
  medianDetail: "na osnovu {{n}} riješenih",
  notEnough: "Potrebno najmanje 5 prijava",
  trendTitle: "Prijavljeno i riješeno",
  trendTable: "Prijavljeno i riješeno, tabela po periodima",
  trendTakeaway: "U ovom periodu prijavljeno je {{created}}, a riješeno {{resolved}} prijava.",
  created: "Prijavljeno",
  resolvedSeries: "Riješeno",
  categoriesTitle: "Po kategorijama",
  other: "Ostalo",
  statusTitle: "Status prijava iz perioda",
  statusGroups: { open: "Otvoreno", resolved: "Riješeno", progress: "U rješavanju", closed: "Odbijeno ili duplikat" },
  total: "ukupno",
  areasTitle: "Najaktivnija područja",
  unassignedArea: "Neodređeno područje",
  hotspotsTitle: "Mjesta s najviše prijava",
  hotspotsTakeaway: "Do pet polja od oko 300 × 300 m s najviše prijava iz odabranog perioda, svako s bar dvije. Duplikati se ne broje.",
  hotspotsOpenMap: "Pogledaj sva područja na mapi",
  hotspotsMapNote: "Mapa po područjima prikazuje sve prijave do danas, ne samo odabrani period.",
  hotspotsEmpty: "U odabranom periodu nijedno polje nema više od jedne prijave.",
  showTable: "Prikaži kao tabelu",
  showChart: "Prikaži grafikon",
  tableDate: "Period",
  tableCount: "Broj",
  tableShare: "Udio",
  empty: "U ovom periodu nema prijava. Odaberi duži period.",
  methodologyTitle: "Kako računamo",
  methodology: {
    cohort: "Prijavljeno: prijave napravljene u odabranom periodu. Sakrivene i obrisane prijave se ne računaju.",
    resolved: "Riješeno: prijave riješene u odabranom periodu, bez obzira na to kada su prijavljene. Zato se može razlikovati od broja riješenih u stopi rješavanja.",
    rate: "Stopa rješavanja: riješene ÷ (sve iz perioda − odbijene − duplikati).",
    median: "Medijan rješavanja: vrijeme od prijave do rješenja za prijave riješene u periodu. Prikazuje se tek od 5 riješenih.",
    trend: "Poređenje: isti broj dana neposredno prije odabranog perioda; ne prikazuje se ako je tada bilo manje od 5 prijava.",
    density:
      "Mjesta s najviše prijava i mapa „Prijave po području“: vidljive prijave bez duplikata, prebrojane u poljima od oko 300 × 300 m. Područje polja je mjesna zajednica ili općina kojoj pripada najviše njegovih prijava.",
    time: "Svi datumi su po lokalnom vremenu grada.",
  },
  version: "Metodologija {{version}}",
} as const;

addStrings({ analytics });
