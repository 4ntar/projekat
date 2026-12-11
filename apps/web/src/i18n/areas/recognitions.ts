// Bosnian strings for recognitions on profiles.
// They load with the code that imports this module, not with the app's entry (docs/PERFORMANCE.md §1).
// Every file that uses "recognitions.*" keys imports this module (src/i18n/areas.test.ts).
import { addStrings } from "@/i18n/strings";

export const recognitions = {
  title: "Priznanja",
  howTo: "Kako se dobija:",
  levelSr: "nivo: najmanje {{level}} riješenih prijava",
  emptyOwn: "Još nemaš priznanja. Dobijaju se za prihvaćene i riješene prijave, provjeru rješenja i završene inicijative, nikad samo za broj prijava.",
  emptyPublic: "Još nema priznanja.",
  noteOwn: "Računaju se samo prijave objavljene pod tvojim imenom, ne anonimne ni sakrivene. Dok je profil javan, priznanja vide i drugi. Nema bodova ni rang-liste.",
  notePublic: "Priznanja se računaju iz podataka na platformi, nikad samo iz broja prijava. Nema bodova ni rang-liste.",
  allTitle: "Sva priznanja i kako se dobijaju",
  items: {
    FIRST_STEP: { name: "Prvi korak", how: "Služba prihvati tvoju prvu prijavu: potvrdi je ili počne raditi na njoj." },
    RESOLVED_WITH_YOU: { name: "Riješeno uz tvoju pomoć", how: "Tvoje prijave budu riješene. Tri nivoa: 1, 5 i 20 riješenih prijava." },
    RELIABLE_SOURCE: { name: "Pouzdan izvor", how: "Služba prihvati najmanje 5 tvojih prijava, a odbije ili označi kao duplikat najviše svaku petu pregledanu." },
    VERIFIER: { name: "Provjerivač", how: "Na 3 različite riješene prijave potvrdiš rješenje ili javiš da problem nije riješen. Javljanje da nije riješen računa se kad ga služba prihvati." },
    ORGANIZER: { name: "Organizator", how: "Organizuješ inicijativu građana koja bude završena." },
  },
} as const;

addStrings({ recognitions });
