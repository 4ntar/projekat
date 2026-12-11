// Bosnian strings for the data sources page.
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "sources.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const sources = {
  title: "Izvori podataka",
  lead: "Odakle dolaze podaci koje vidiš na MojGrad.ba i pod kojim uslovima ih koristimo.",
  map: {
    title: "Mapa",
    body: "Podloga mape dolazi od OpenStreetMap. Podaci: © OpenStreetMap saradnici, dostupni pod licencom Open Database License (ODbL). Tvoj preglednik učitava pločice mape direktno, a atribucija je vidljiva na svakoj mapi.",
  },
  geo: {
    title: "Adrese",
    body: "Kada u prijavi postaviš pin ili potvrdiš pretragu adrese, naš server pita servis Nominatim (OpenStreetMap). Upiti idu najviše jednom u sekundi, rezultati se pamte, a pretraga se pokreće tek kad je potvrdiš, bez automatskog dovršavanja.",
  },
  data: {
    title: "Prijave, institucije i statistika",
    body: "Prijave, fotografije i komentare objavljuju korisnici platforme. Statistika se računa direktno iz prijava u bazi. U ovoj demo verziji prijave, institucije i njihove aktivnosti su simulirani i označeni oznakama Demo i Simulacija.",
  },
  air: {
    title: "Kvalitet zraka",
    body: "Kada je uključen, server preuzima posljednja mjerenja službenih stanica u gradu od projekta World Air Quality Index (WAQI), najviše svakih 30 minuta. Uz svako mjerenje navodimo WAQI i agenciju koja je mjerila i napominjemo da podaci nisu u potpunosti provjereni. Po uslovima korištenja WAQI ne čuvamo historiju mjerenja i ne pravimo rang-liste gradova ni stanica. WAQI-ju šaljemo samo granice grada, nikad tvoju lokaciju.",
  },
  news: {
    title: "Vijesti i obavještenja",
    body: "Službena obavještenja objavljuje osoblje institucija na platformi. Od vanjskih izvora prikazujemo samo naslov i link, a sažetak samo uz zabilježenu dozvolu izvora. Trenutno nije uključen nijedan vanjski izvor.",
    list: "Izvori na platformi",
    demo: "Demo izvor, izmišljen sadržaj",
    permission: {
      NOT_REQUESTED: "Dozvola nije tražena",
      REQUESTED: "Dozvola zatražena",
      GRANTED: "Dozvola odobrena",
      DENIED: "Dozvola odbijena",
      NOT_REQUIRED: "Dozvola nije potrebna",
    },
    active: "aktivan",
    inactive: "isključen",
    updated: "ažurirano {{time}}",
    empty: "Nema registrovanih izvora vijesti.",
  },
} as const;

addStrings({ sources });
