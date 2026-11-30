// Simulated institutions with generic names (ARCHITECTURE G-16): never real company names, always
// verification = SIMULATED, so the UI shows the "Simulacija" badge.
import { SEED_CITIES } from "./cities.ts";

export interface SeedInstitution {
  slug: string;
  city: string;
  name: string;
  shortName: string;
  type: "CITY_ADMINISTRATION" | "MUNICIPALITY" | "DISTRICT_GOVERNMENT" | "PUBLIC_UTILITY" | "PUBLIC_COMPANY";
  isCoordinator: boolean;
  /** Admin-unit slugs this body covers. Omitted = the whole city (DATABASE_DESIGN §4). */
  jurisdiction?: string[];
  departments: string[];
  categories: string[];
  description: string;
}

const SIMULATION_NOTE = "Simulirana institucija za potrebe demonstracije platforme MojGrad.ba. Ne predstavlja stvarnu gradsku službu niti njene aktivnosti.";

const ROADS = ["ostecenja-cesta", "udarne-rupe", "osteceni-trotoari", "saobracajna-signalizacija", "autobuska-stajalista"];
const WASTE_SPACES = ["divlje-deponije", "neodvezen-otpad", "zelene-povrsine", "djecija-igralista", "javne-klupe"];
const WATER = ["vodovod", "kanalizacija"];
const GENERAL = ["javni-objekti", "pristupacnost", "buka-i-zagadjenje", "ostalo"];

const SARAJEVO: SeedInstitution[] = [
  {
    slug: "gradska-uprava-sarajevo",
    city: "sarajevo",
    name: "Gradska uprava — Sarajevo",
    shortName: "Gradska uprava",
    type: "CITY_ADMINISTRATION",
    isCoordinator: true,
    departments: ["Odjel za komunalne poslove", "Odjel za saobraćaj", "Odjel za pristupačnost i inkluziju"],
    categories: GENERAL,
    description: `Koordinira prijave i prosljeđuje ih nadležnim službama. ${SIMULATION_NOTE}`,
  },
  {
    slug: "sluzba-za-javnu-rasvjetu-sarajevo",
    city: "sarajevo",
    name: "Služba za javnu rasvjetu — Sarajevo",
    shortName: "Javna rasvjeta",
    type: "PUBLIC_UTILITY",
    isCoordinator: false,
    departments: ["Održavanje javne rasvjete"],
    categories: ["javna-rasvjeta"],
    description: `Održavanje ulične i parkovske rasvjete. ${SIMULATION_NOTE}`,
  },
  {
    slug: "komunalna-sluzba-sarajevo",
    city: "sarajevo",
    name: "Komunalna služba — Sarajevo",
    shortName: "Komunalna služba",
    type: "PUBLIC_UTILITY",
    isCoordinator: false,
    departments: ["Odvoz otpada", "Zelene površine i parkovi"],
    categories: WASTE_SPACES,
    description: `Odvoz otpada, čistoća javnih površina, parkovi i igrališta. ${SIMULATION_NOTE}`,
  },
  {
    slug: "sluzba-za-vodu-i-kanalizaciju-sarajevo",
    city: "sarajevo",
    name: "Služba za vodu i kanalizaciju — Sarajevo",
    shortName: "Voda i kanalizacija",
    type: "PUBLIC_UTILITY",
    isCoordinator: false,
    departments: ["Održavanje vodovodne i kanalizacione mreže"],
    categories: WATER,
    description: `Održavanje vodovodne i kanalizacione mreže. ${SIMULATION_NOTE}`,
  },
  {
    slug: "sluzba-za-ceste-i-saobracaj-sarajevo",
    city: "sarajevo",
    name: "Služba za ceste i saobraćaj — Sarajevo",
    shortName: "Ceste i saobraćaj",
    type: "PUBLIC_COMPANY",
    isCoordinator: false,
    departments: ["Održavanje cesta", "Saobraćajna signalizacija"],
    categories: ROADS,
    description: `Održavanje cesta, trotoara, stajališta i saobraćajne signalizacije. ${SIMULATION_NOTE}`,
  },
];

// One body per Sarajevo municipality. Within its units it outranks the city-wide services for the
// categories it handles (routing prefers the most specific jurisdiction).
const sarajevoUnits = SEED_CITIES.find((c) => c.slug === "sarajevo")?.units ?? [];
const SARAJEVO_MUNICIPAL: SeedInstitution[] = sarajevoUnits
  .filter((u) => u.type === "MUNICIPALITY")
  .map((m) => ({
    slug: `opcinske-sluzbe-${m.slug}`,
    city: "sarajevo",
    name: `Općinske službe — ${m.name}`,
    shortName: `Općinske službe ${m.name}`,
    type: "MUNICIPALITY" as const,
    isCoordinator: false,
    jurisdiction: [m.slug, ...sarajevoUnits.filter((u) => u.parent === m.slug).map((u) => u.slug)],
    departments: ["Služba za komunalne poslove i infrastrukturu", "Mjesne zajednice"],
    categories: ["djecija-igralista", "javne-klupe", "javni-objekti"],
    description: `Lokalna infrastruktura, igrališta i objekti u nadležnosti općine ${m.name}. ${SIMULATION_NOTE}`,
  }));

const OTHERS: SeedInstitution[] = SEED_CITIES.filter((c) => c.slug !== "sarajevo").flatMap((c) => {
  const district = c.kind === "DISTRICT";
  return [
    {
      slug: district ? "uprava-brcko-distrikta" : `gradska-uprava-${c.slug}`,
      city: c.slug,
      name: district ? "Uprava Brčko distrikta" : `Gradska uprava — ${c.name}`,
      shortName: district ? "Uprava distrikta" : "Gradska uprava",
      type: district ? ("DISTRICT_GOVERNMENT" as const) : ("CITY_ADMINISTRATION" as const),
      isCoordinator: true,
      departments: ["Odjel za komunalne poslove", "Odjel za saobraćaj i ceste"],
      categories: [...ROADS, "javna-rasvjeta", ...GENERAL],
      description: `Koordinira prijave i prosljeđuje ih nadležnim službama. ${SIMULATION_NOTE}`,
    },
    {
      slug: `komunalna-sluzba-${c.slug}`,
      city: c.slug,
      name: `Komunalna služba — ${c.name}`,
      shortName: "Komunalna služba",
      type: "PUBLIC_UTILITY" as const,
      isCoordinator: false,
      departments: ["Odvoz otpada i čistoća", "Vodovod i kanalizacija", "Zelene površine"],
      categories: [...WASTE_SPACES, ...WATER],
      description: `Odvoz otpada, vodovod i kanalizacija, zelene površine. ${SIMULATION_NOTE}`,
    },
  ];
});

export const SEED_INSTITUTIONS: SeedInstitution[] = [...SARAJEVO, ...SARAJEVO_MUNICIPAL, ...OTHERS];
