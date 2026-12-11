// Bosnian strings for city air quality (home card and page).
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "air.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const air = {
  homeTitle: "Zrak danas",
  title: "Kvalitet zraka u {{city}}",
  lead: "Posljednja mjerenja službenih stanica za kvalitet zraka u gradu, s mreže projekta World Air Quality Index (WAQI). Bez historije: za svaku stanicu prikazujemo samo posljednje mjerenje.",
  aboutSource:
    "Podatke daje projekat World Air Quality Index (WAQI) iz mjerenja službenih stanica. Podaci nisu u potpunosti provjereni.",
  index: "Indeks kvaliteta zraka (AQI)",
  indexShort: "indeks kvaliteta zraka",
  categories: {
    good: "Dobar",
    moderate: "Umjeren",
    sensitive: "Nezdrav za osjetljive grupe",
    unhealthy: "Nezdrav",
    very_unhealthy: "Vrlo nezdrav",
    hazardous: "Opasan",
  },
  // US EPA (airnow.gov, „AQI Basics"), translated.
  meanings: {
    good: "Kvalitet zraka je zadovoljavajući, a zagađenje predstavlja mali ili nikakav rizik.",
    moderate: "Kvalitet zraka je prihvatljiv, ali za neke ljude, naročito one neuobičajeno osjetljive na zagađenje, može postojati rizik.",
    sensitive: "Osjetljive grupe mogu osjetiti zdravstvene posljedice. Kod ostalih je to manje vjerovatno.",
    unhealthy: "Neki ljudi mogu osjetiti zdravstvene posljedice, a osjetljive grupe ozbiljnije.",
    very_unhealthy: "Zdravstveno upozorenje: rizik od zdravstvenih posljedica povećan je za sve.",
    hazardous: "Upozorenje o vanrednom stanju: svi će vjerovatnije osjetiti zdravstvene posljedice.",
  },
  pollutants: { pm25: "PM2,5", pm10: "PM10", no2: "NO₂", o3: "O₃", so2: "SO₂", co: "CO" },
  pollutantNames: {
    pm25: "fine čestice",
    pm10: "lebdeće čestice",
    no2: "azot-dioksid",
    o3: "ozon",
    so2: "sumpor-dioksid",
    co: "ugljen-monoksid",
  },
  highestOne: "Stanica {{station}}",
  highestOfMany: "Najviša vrijednost u gradu: stanica {{station}}",
  measured: "Mjereno",
  measuredToday: "danas u {{time}}",
  measuredUnknown: "vrijeme mjerenja nije poznato",
  stale: "Mjerenje starije od {{hours}} sata",
  noCurrent: "Nema trenutnog indeksa.",
  noCurrentText: "Stanica trenutno ne šalje vrijednosti.",
  dominant: "glavni zagađivač",
  perPollutant: "Indeks po zagađivaču",
  perPollutantNote: "Vrijednosti su indeksi na istoj skali kao ukupni indeks, a ne koncentracije.",
  measuredBy: "Podaci",
  stationPage: "Stanica na {{host}}",
  allStations: "Sve stanice i zagađivači",
  noStation: "Nema mjerne stanice",
  noStationText: "U ovom gradu nema službene stanice za kvalitet zraka na mreži WAQI.",
  unavailable: "Podaci o zraku trenutno nisu dostupni",
  unavailableText: "Izvor podataka se nije javio. Pokušaj ponovo malo kasnije.",
  noFresh: "Nema svježih mjerenja",
  noFreshText: "Nijedna stanica nije poslala mjerenje u posljednja {{hours}} sata.",
  source: "Izvor:",
  sourceAgencies: "mjerenja:",
  notVerified: "Podaci nisu u potpunosti provjereni.",
  fetched: "Preuzeto {{time}}. Server preuzima nova mjerenja najviše svakih 30 minuta.",
  scaleTitle: "Šta znače kategorije",
  scaleNote: "Skala indeksa kvaliteta zraka agencije US EPA, kakvu koristi i aqicn.org. Opisi su prevod opisa agencije US EPA.",
  range: "{{min}}–{{max}}",
  rangeOpen: "{{min}}+",
} as const;

addStrings({ air });
