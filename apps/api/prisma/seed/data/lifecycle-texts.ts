// Bosnian texts for seeded lifecycle events, comments and resolution feedback
// (docs/DATABASE_DESIGN.md §13). Institutions write formally ("Vi"), citizens informally.
// `{ref}` is replaced with the canonical report's public number once the database assigns it.

/** Optional public notes on forward moves (reasons are not required for these). */
export const STATUS_NOTES = {
  UNDER_REVIEW: [
    "Prijava je zaprimljena i proslijeđena na provjeru.",
    "Provjeravamo navode iz prijave.",
    "Prijava je u obradi, ekipa će obići lokaciju.",
  ],
  VERIFIED: [
    "Ekipa je obišla lokaciju i potvrdila navode iz prijave.",
    "Problem je potvrđen na terenu.",
    "Prijava je osnovana i uvrštena u plan rada.",
  ],
  PLANNED: [
    "Sanacija je uvrštena u plan radova za naredni period.",
    "Radovi su planirani u okviru redovnog održavanja.",
    "Čeka se isporuka materijala, nakon čega slijede radovi.",
  ],
  IN_PROGRESS: [
    "Ekipa je započela radove na lokaciji.",
    "Radovi su u toku.",
    "Ekipa je na terenu i radi na otklanjanju problema.",
  ],
} as const;

export const REJECTION_REASONS: readonly string[] = [
  "Lokacija se nalazi na privatnom zemljištu, pa otklanjanje problema nije u nadležnosti javnih službi.",
  "Ekipa je obišla lokaciju i nije utvrdila prijavljeni problem.",
  "Prijava ne sadrži dovoljno podataka da bi se problem pronašao na terenu. Molimo da podnesete novu prijavu s preciznijom lokacijom.",
  "Za ovu vrstu problema nadležna je druga institucija. Podnosiocu preporučujemo da se obrati nadležnoj inspekciji.",
  "Objekat nije u javnom vlasništvu; vlasnik je obaviješten o problemu.",
];

export const CATEGORY_REJECTION_REASONS: Readonly<Record<string, readonly string[]>> = {
  "buka-i-zagadjenje": ["Mjerenjem nije utvrđeno prekoračenje dozvoljenog nivoa buke."],
  "zelene-povrsine": ["Održavanje ove površine je obaveza upravitelja stambene zgrade, kojem je prijava proslijeđena."],
  "neodvezen-otpad": ["Odvoz je obavljen po rasporedu prije obrade prijave i na lokaciji nije zatečen otpad."],
};

export const DUPLICATE_REASONS: readonly string[] = [
  "Isti problem je već prijavljen u prijavi {ref}. Status pratite na toj prijavi.",
  "Ova prijava se odnosi na isti problem kao prijava {ref}. Pratioci su dodani izvornoj prijavi.",
  "Duplikat prijave {ref}. Svi daljnji koraci bit će objavljeni na izvornoj prijavi.",
];

/** RESOLVED → REOPENED after an accepted "Nije riješeno" feedback. */
export const REOPEN_REASONS: readonly string[] = [
  "Na osnovu povratne informacije građana ponovo smo provjerili stanje na terenu. Problem nije u potpunosti otklonjen i prijava se vraća u rad.",
  "Prihvaćen je zahtjev za ponovno razmatranje: popravka nije bila trajna, pa se prijava ponovo otvara.",
];

/** Public reasons for the backward moves the seed uses. */
export const BACKWARD_REASONS: Readonly<Record<"IN_PROGRESS>PLANNED" | "PLANNED>VERIFIED", readonly string[]>> = {
  "IN_PROGRESS>PLANNED": [
    "Radovi su privremeno obustavljeni zbog vremenskih uslova i bit će nastavljeni u narednom terminu.",
    "Zbog hitnih intervencija na drugoj lokaciji radovi su pomjereni za naredni termin.",
  ],
  "PLANNED>VERIFIED": [
    "Planirani termin je otkazan; prijava će ponovo biti uvrštena u plan radova.",
    "Plan radova je izmijenjen, a novi termin bit će naknadno određen.",
  ],
};

/** Internal notes on assignments (staff only). */
export const ASSIGNMENT_NOTES: readonly string[] = [
  "Hitno: blizina škole.",
  "Provjeriti zajedno sa sličnim prijavama u ulici.",
  "Uvrstiti u sedmični plan rada.",
  "Lokacija je već ranije prijavljivana.",
];

/** Extra supportive comments that only fit some category groups (added to the generic ones). */
export const SUPPORT_BY_GROUP: Readonly<Record<string, readonly string[]>> = {
  ROADS_TRAFFIC: ["Najgore je kad pada kiša.", "Ovo je zaista opasno, posebno noću.", "Slažem se, i u susjednoj ulici je slično."],
  LIGHTING: ["Ovo je zaista opasno, posebno noću.", "Uveče se ovuda skoro ne može proći."],
  WASTE: ["Miris se osjeti i u stanovima.", "Slažem se, i kod susjednih zgrada je slično."],
  WATER: ["Najgore je kad pada kiša.", "Šteta je što se ovo ne riješi odmah."],
  PUBLIC_SPACES: ["Djeca ovdje provode mnogo vremena, treba popraviti što prije."],
  ACCESSIBILITY: ["Ovo je veliki problem za osobe u kolicima.", "Podržavam, pristupačnost mora biti prioritet."],
  ENVIRONMENT: ["Stanari su zaista ogorčeni.", "Slažem se, ovo traje predugo."],
};

export const CITIZEN_COMMENTS = {
  support: [
    "I ja svaki dan prolazim ovuda, stanje je zaista loše.",
    "Potvrđujem, i danas je isto.",
    "Podržavam, ovo je trebalo davno riješiti.",
    "Isto primjećujem svako jutro na putu do posla.",
    "Konačno je neko prijavio, hvala!",
  ],
  question: ["Ima li kakvih novosti?", "Zna li se kada će ovo biti riješeno?", "Ima li informacija o terminu popravke?"],
  stillBroken: [
    "Stanje je i dalje isto.",
    "Molimo da se ovo ubrza, svakim danom je sve gore.",
    "Prošlo je dosta vremena, a ništa se ne mijenja.",
  ],
  thanks: [
    "Hvala, sada je mnogo bolje!",
    "Super, konačno je riješeno.",
    "Pohvala ekipi, brzo su reagovali.",
    "Jutros je sve bilo uredu, hvala.",
  ],
  reply: [
    "Slažem se.",
    "Tačno tako.",
    "Isto mislim, nadam se da će brzo reagovati.",
    "Hvala na informaciji.",
    "Vidjet ćemo, nadam se da neće dugo trajati.",
  ],
  authorUpdate: ["Hvala svima na podršci.", "Stanje je od jučer još gore.", "Dodatno: problem je i dalje prisutan, molim da se ubrza."],
} as const;

/** Official responses by the stage the report is in when they are posted. */
export const OFFICIAL_COMMENTS = {
  VERIFIED: [
    "Poštovani, zahvaljujemo na prijavi. Problem je potvrđen na terenu i uvršten u plan rada.",
    "Prijava je zaprimljena i proslijeđena nadležnoj ekipi. O daljnjim koracima obavještavat ćemo Vas ovdje.",
  ],
  PLANNED: [
    "Sanacija je planirana u okviru redovnog održavanja. Okvirni termin je naveden na prijavi i bit će ažuriran ako dođe do promjena.",
  ],
  IN_PROGRESS: [
    "Ekipa je na lokaciji i radovi su u toku. Molimo građane za strpljenje i oprez u zoni radova.",
    "Radovi su počeli i trebali bi biti završeni u narednih nekoliko dana.",
  ],
  RESOLVED: [
    "Radovi su završeni. Ako primijetite da problem i dalje postoji, javite nam putem povratne informacije na prijavi.",
    "Problem je otklonjen. Zahvaljujemo građanima na prijavi i strpljenju.",
  ],
  answer: [
    "Poštovani, prijava je u planu rada za naredne sedmice. Hvala na strpljenju.",
    "Poštovani, ekipa će izaći na teren čim vremenski uslovi dozvole.",
  ],
} as const;

export const FEEDBACK_TEXTS = {
  confirmed: ["Potvrđujem, sve je popravljeno.", "Sve je uredu, hvala!", "Riješeno, hvala na brzoj reakciji."],
  notResolved: [
    "Popravka je potrajala samo nekoliko dana, problem se ponovo pojavio.",
    "Saniran je samo dio, ostatak je i dalje isti.",
    "Nakon prve kiše sve je opet kao prije.",
    "Stanje na terenu je isto kao i prije prijave.",
  ],
  accepted: [
    "Hvala na povratnoj informaciji. Ponovnom provjerom utvrdili smo da problem nije u potpunosti otklonjen.",
    "Zahtjev je prihvaćen, ekipa će ponovo izaći na teren.",
  ],
  declined: [
    "Ekipa je ponovo obišla lokaciju i utvrdila da je problem otklonjen. Ako primijetite novo oštećenje, molimo da podnesete novu prijavu.",
    "Provjerom na terenu utvrđeno je da su radovi izvedeni u skladu s planom. Zahvaljujemo na praćenju.",
  ],
} as const;
