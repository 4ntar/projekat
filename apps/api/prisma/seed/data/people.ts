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

/** A field worker (Phase 14.4, ADR 026): an ordinary account with a WORKER membership, no staff authority. */
export interface SeedWorker {
  email: string;
  name: string;
  city: string;
  institution: string; // institution slug
}

/** City or municipal leadership (Phase 14.5, ADR 027): reads the city overview, no staff authority. */
export interface SeedLeader {
  email: string;
  name: string;
  city: string;
  institution: string; // institution slug: a city administration, a municipality or a district government
  title: string;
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
  // Every institution that receives demo reports has at least one officer, so each staff entry in
  // the seeded report histories comes from the assigned institution itself (seed v2).
  { email: `kemal.smajlovic@${DEMO_DOMAIN}`, name: "Kemal Smajlović", city: "sarajevo", institution: "sluzba-za-vodu-i-kanalizaciju-sarajevo", department: "Održavanje vodovodne i kanalizacione mreže", role: "OFFICER", title: "Dispečer dežurne službe" },
  { email: `samra.beslija@${DEMO_DOMAIN}`, name: "Samra Bešlija", city: "sarajevo", institution: "sluzba-za-ceste-i-saobracaj-sarajevo", department: "Održavanje cesta", role: "OFFICER", title: "Inženjerka za održavanje cesta", showNamePublicly: true },
  { email: `alen.fazlic@${DEMO_DOMAIN}`, name: "Alen Fazlić", city: "sarajevo", institution: "opcinske-sluzbe-centar", department: "Služba za komunalne poslove i infrastrukturu", role: "OFFICER", title: "Referent za komunalnu infrastrukturu" },
  { email: `belma.dedic@${DEMO_DOMAIN}`, name: "Belma Dedić", city: "sarajevo", institution: "opcinske-sluzbe-stari-grad", department: "Služba za komunalne poslove i infrastrukturu", role: "OFFICER", title: "Referentica za komunalnu infrastrukturu" },
  { email: `zijad.music@${DEMO_DOMAIN}`, name: "Zijad Mušić", city: "sarajevo", institution: "opcinske-sluzbe-novo-sarajevo", department: "Služba za komunalne poslove i infrastrukturu", role: "OFFICER", title: "Referent za komunalnu infrastrukturu" },
  { email: `medina.hrnjic@${DEMO_DOMAIN}`, name: "Medina Hrnjić", city: "sarajevo", institution: "opcinske-sluzbe-novi-grad", department: "Služba za komunalne poslove i infrastrukturu", role: "OFFICER", title: "Referentica za komunalnu infrastrukturu" },
  { email: `elvir.mustafic@${DEMO_DOMAIN}`, name: "Elvir Mustafić", city: "tuzla", institution: "komunalna-sluzba-tuzla", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Dispečer", showNamePublicly: true },
  { email: `nenad.todorovic@${DEMO_DOMAIN}`, name: "Nenad Todorović", city: "banja-luka", institution: "komunalna-sluzba-banja-luka", department: "Vodovod i kanalizacija", role: "OFFICER", title: "Referent" },
  { email: `marija.barbaric@${DEMO_DOMAIN}`, name: "Marija Barbarić", city: "mostar", institution: "komunalna-sluzba-mostar", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Referentica" },
  { email: `adisa.kahrimanovic@${DEMO_DOMAIN}`, name: "Adisa Kahrimanović", city: "zenica", institution: "komunalna-sluzba-zenica", department: "Zelene površine", role: "OFFICER", title: "Referentica" },
  { email: `samir.bajric@${DEMO_DOMAIN}`, name: "Samir Bajrić", city: "bihac", institution: "komunalna-sluzba-bihac", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Dispečer" },
  { email: `milena.djokic@${DEMO_DOMAIN}`, name: "Milena Đokić", city: "bijeljina", institution: "komunalna-sluzba-bijeljina", department: "Vodovod i kanalizacija", role: "OFFICER", title: "Referentica" },
  { email: `zoran.mitric@${DEMO_DOMAIN}`, name: "Zoran Mitrić", city: "brcko", institution: "komunalna-sluzba-brcko", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Referent" },
  { email: `dejan.radulovic@${DEMO_DOMAIN}`, name: "Dejan Radulović", city: "prijedor", institution: "komunalna-sluzba-prijedor", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Referent" },
  { email: `snezana.petkovic@${DEMO_DOMAIN}`, name: "Snežana Petković", city: "doboj", institution: "komunalna-sluzba-doboj", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Referentica" },
  { email: `mladen.bogdanovic@${DEMO_DOMAIN}`, name: "Mladen Bogdanović", city: "trebinje", institution: "komunalna-sluzba-trebinje", department: "Odvoz otpada i čistoća", role: "OFFICER", title: "Referent" },
];

// Field workers of the busiest demo institutions. Their seeded tasks are all still open (seed/work.ts): no
// completion photos exist for demo data, so nothing is shown as submitted, returned or approved.
export const SEED_WORKERS: SeedWorker[] = [
  { email: `haris.kapetanovic@${DEMO_DOMAIN}`, name: "Haris Kapetanović", city: "sarajevo", institution: "gradska-uprava-sarajevo" },
  { email: `mustafa.ibrisevic@${DEMO_DOMAIN}`, name: "Mustafa Ibrišević", city: "sarajevo", institution: "komunalna-sluzba-sarajevo" },
  { email: `dario.perkovic@${DEMO_DOMAIN}`, name: "Dario Perković", city: "sarajevo", institution: "sluzba-za-javnu-rasvjetu-sarajevo" },
  { email: `nermin.colic@${DEMO_DOMAIN}`, name: "Nermin Čolić", city: "sarajevo", institution: "sluzba-za-ceste-i-saobracaj-sarajevo" },
  { email: `amar.salkic@${DEMO_DOMAIN}`, name: "Amar Salkić", city: "tuzla", institution: "komunalna-sluzba-tuzla" },
];

// One city-wide and one municipal leader, both granted by the Super Admin (only a Super Admin grants LEADERSHIP).
export const SEED_LEADERS: SeedLeader[] = [
  { email: `jasna.catic@${DEMO_DOMAIN}`, name: "Jasna Ćatić", city: "sarajevo", institution: "gradska-uprava-sarajevo", title: "Kabinet gradonačelnika" },
  { email: `emir.hadziselimovic@${DEMO_DOMAIN}`, name: "Emir Hadžiselimović", city: "sarajevo", institution: "opcinske-sluzbe-centar", title: "Kabinet načelnika općine" },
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
