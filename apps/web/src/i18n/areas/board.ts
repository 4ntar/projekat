// Bosnian strings for the city notice board (page and home strip).
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "board.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const board = {
  title: "Oglasna ploča {{city}}",
  lead: "Službena obavještenja institucija: zatvaranja ulica, prekidi snabdijevanja, planirani radovi i akcije u zajednici. Na vrhu je ono što važi sada.",
  viewLabel: "Prikaz",
  views: { board: "Obavještenja", news: "Vijesti" },
  filters: {
    type: "Vrsta obavještenja",
    allTypes: "Sve vrste",
    institution: "Institucija",
    allInstitutions: "Sve institucije",
    reset: "Poništi filtere",
  },
  groups: {
    active: "Sada na snazi",
    upcoming: "Uskoro",
    undated: "Ostala obavještenja",
    archive: "Arhiva",
  },
  hints: {
    active: "Obavještenja čiji period upravo traje.",
    upcoming: "Počinju kasnije; prvo ono što počinje najranije.",
    undated: "Obavještenja bez datuma.",
    archive: "Obavještenja koja su završila u posljednjih {{days}} dana.",
  },
  noneActive: "Trenutno ništa nije na snazi.",
  showArchive: "Prikaži arhivu ({{n}})",
  hideArchive: "Sakrij arhivu",
  empty: "Na oglasnoj ploči još nema obavještenja",
  emptyText: "Kada institucija objavi zatvaranje ulice, prekid snabdijevanja ili planirane radove, obavještenje će se pojaviti ovdje.",
  emptyFiltered: "Nema obavještenja za odabrane filtere",
  homeTitle: "Obavještenja na snazi",
  homeLink: "Oglasna ploča",
  summaryMore_one: "i još {{count}} na ploči",
  summaryMore_few: "i još {{count}} na ploči",
  summaryMore_other: "i još {{count}} na ploči",
} as const;

addStrings({ board });
