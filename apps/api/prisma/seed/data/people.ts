// Fictional demo accounts (docs/DATABASE_DESIGN.md §13). Non-routable addresses; any resemblance
// to real people is coincidental. Credentials are test values for local development only.

export const DEMO_DOMAIN = "demo.mojgrad.local";
/** Test password shared by every demo account. Local development only; see ../README.md. */
export const DEMO_PASSWORD = "Demo-MojGrad-2026!";

export interface SeedStaff {
  email: string;
  name: string;
  city: string;
  institution: string; // institution slug
  department?: string;
  role: "OFFICER" | "INSTITUTION_ADMIN";
  title: string;
  showNamePublicly?: boolean;
}

export const SEED_ADMINS = [
  { email: `admin@${DEMO_DOMAIN}`, name: "Selma Hadžić", role: "SUPER_ADMIN" as const, city: "sarajevo" },
  { email: `moderator@${DEMO_DOMAIN}`, name: "Nermin Kovač", role: "MODERATOR" as const, city: "tuzla" },
  { email: `moderator2@${DEMO_DOMAIN}`, name: "Ivana Marić", role: "MODERATOR" as const, city: "mostar" },
];

export const SEED_STAFF: SeedStaff[] = [
  { email: `lejla.begic@${DEMO_DOMAIN}`, name: "Lejla Begić", city: "sarajevo", institution: "gradska-uprava-sarajevo", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica za komunalne poslove", showNamePublicly: true },
  { email: `mirza.delic@${DEMO_DOMAIN}`, name: "Mirza Delić", city: "sarajevo", institution: "gradska-uprava-sarajevo", role: "INSTITUTION_ADMIN", title: "Koordinator prijava" },
  { email: `emir.mehic@${DEMO_DOMAIN}`, name: "Emir Mehić", city: "sarajevo", institution: "sluzba-za-javnu-rasvjetu-sarajevo", department: "Održavanje javne rasvjete", role: "OFFICER", title: "Rukovodilac održavanja" },
  { email: `sanja.petrovic@${DEMO_DOMAIN}`, name: "Sanja Petrović", city: "sarajevo", institution: "komunalna-sluzba-sarajevo", department: "Odvoz otpada", role: "OFFICER", title: "Dispečerka" },
  { email: `adnan.hodzic@${DEMO_DOMAIN}`, name: "Adnan Hodžić", city: "tuzla", institution: "gradska-uprava-tuzla", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referent" },
  { email: `milica.jovanovic@${DEMO_DOMAIN}`, name: "Milica Jovanović", city: "banja-luka", institution: "gradska-uprava-banja-luka", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica" },
  { email: `ante.ivankovic@${DEMO_DOMAIN}`, name: "Ante Ivanković", city: "mostar", institution: "gradska-uprava-mostar", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referent" },
  { email: `amela.sabic@${DEMO_DOMAIN}`, name: "Amela Šabić", city: "zenica", institution: "gradska-uprava-zenica", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica" },
  { email: `edin.mujic@${DEMO_DOMAIN}`, name: "Edin Mujić", city: "bihac", institution: "gradska-uprava-bihac", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referent" },
  { email: `nikola.savic@${DEMO_DOMAIN}`, name: "Nikola Savić", city: "bijeljina", institution: "gradska-uprava-bijeljina", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referent" },
  { email: `jasmina.ilic@${DEMO_DOMAIN}`, name: "Jasmina Ilić", city: "brcko", institution: "uprava-brcko-distrikta", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica" },
  { email: `dragana.stojic@${DEMO_DOMAIN}`, name: "Dragana Stojić", city: "prijedor", institution: "gradska-uprava-prijedor", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica" },
  { email: `ognjen.lazic@${DEMO_DOMAIN}`, name: "Ognjen Lazić", city: "doboj", institution: "gradska-uprava-doboj", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referent" },
  { email: `bojana.kovacevic@${DEMO_DOMAIN}`, name: "Bojana Kovačević", city: "trebinje", institution: "gradska-uprava-trebinje", department: "Odjel za komunalne poslove", role: "OFFICER", title: "Referentica" },
];

const CITIZENS_BY_CITY: Record<string, string[]> = {
  sarajevo: [
    "Amra Kurtović", "Haris Pašić", "Lana Kovač", "Tarik Hasanović", "Ajla Softić", "Kenan Alić",
    "Elma Čaušević", "Damir Husić", "Sara Mujkić", "Faruk Zukić", "Nina Bošnjak", "Adis Kadrić",
    "Merima Hadžiahmetović", "Igor Babić", "Dženana Ljubović", "Benjamin Omanović", "Lejla Spahić", "Asja Muratović",
  ],
  tuzla: ["Senad Begović", "Mia Vuković", "Almir Ibrahimović", "Selma Jahić", "Dino Smajić", "Melisa Hrustanović", "Goran Perić"],
  "banja-luka": ["Dragan Popović", "Maja Pavlović", "Stefan Marković", "Jelena Mitrović", "Luka Đurić", "Tamara Kecman", "Srđan Vučković"],
  mostar: ["Jasmin Omerović", "Marko Jurić", "Iva Tomić", "Ema Šarić", "Davor Bošković", "Amina Rizvanović"],
  zenica: ["Vedran Knežević", "Anja Radić", "Mirsad Delić", "Hana Salihović", "Eldar Zec"],
  bihac: ["Alma Hušić", "Emina Ćehić", "Nedim Kurtagić", "Armin Mujagić"],
  bijeljina: ["Vladimir Simić", "Teodora Nikolić", "Uroš Jovičić"],
  brcko: ["Aida Mehmedović", "Petar Lukić", "Ivan Grgić"],
  prijedor: ["Milan Kos", "Azra Hodžić", "Nataša Rodić"],
  doboj: ["Nemanja Ristić", "Lamija Mešić"],
  trebinje: ["Sofija Bjelica", "Andrej Vujović"],
};

const slugify = (name: string) =>
  name
    .toLowerCase()
    .replaceAll("đ", "dj")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/(^\.|\.$)/g, "");

export const SEED_CITIZENS = Object.entries(CITIZENS_BY_CITY).flatMap(([city, names]) =>
  // Every seventh citizen keeps a private profile, so the privacy paths have demo data too.
  names.map((name, i) => ({ email: `${slugify(name)}@${DEMO_DOMAIN}`, name, city, isProfilePublic: i % 7 !== 6 })),
);
