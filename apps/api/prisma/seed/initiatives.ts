// Demo citizen initiatives (Phase 12.1, docs/IMPLEMENTATION_PLAN.md). Three per larger city (the first
// three seed cities) and one elsewhere, all marked is_demo. Exactly one per larger city carries a
// simulated endorsement by the city's coordinator (verification SIMULATED, so the UI shows
// "Simulacija"); the others show "Nije službeno odobreno". Support and sign-up rows are real rows
// of demo citizens and the counters are set from them, so every number on screen can be recounted.
// Runs only while the database has no demo initiatives (like the report seed); --fresh rebuilds.
import type { InitiativeCategory, InitiativeStatus } from "@mojgrad/shared";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { SEED_CITIES, type SeedCity } from "./data/cities.ts";
import { SEED_INSTITUTIONS } from "./data/institutions.ts";
import { SEED_CITIZENS } from "./data/people.ts";
import { DAY, HOUR, withLocalMinutes } from "./local-time.ts";
import { Rng } from "./prng.ts";

interface Plan {
  category: InitiativeCategory;
  status: InitiativeStatus;
  title: (c: SeedCity, street: string, unit: string) => string;
  description: (c: SeedCity, street: string, unit: string) => string;
  goal: string;
  /** Days from now and local start hour; null = no date yet (OPEN). */
  when: { days: number; hour: number; hours: number } | null;
  createdDaysAgo: number;
  endorsed: boolean;
  supporters: number;
  participants: number;
  updates: { body: string; important: boolean; daysAgo: number }[];
}

const LARGE_CITY_PLANS: Plan[] = [
  {
    category: "CLEANUP",
    status: "SCHEDULED",
    title: (_c, street) => `Zajedničko čišćenje zelenih površina: ${street}`,
    description: (_c, street, unit) =>
      `Okupljamo komšije iz naselja ${unit} da zajedno očistimo zelene površine i trotoare uz ulicu ${street}. ` +
      "Otpad odvajamo za reciklažu. Ponesi rukavice ako ih imaš; vreće ćemo podijeliti na licu mjesta.",
    goal: "Očistiti zelene površine i odvojiti otpad za reciklažu",
    when: { days: 6, hour: 10, hours: 3 },
    createdDaysAgo: 9,
    endorsed: true,
    supporters: 14,
    participants: 9,
    updates: [{ body: "Mjesto okupljanja je kod ulaza u park. Ako pada kiša, akcija se pomjera za sedam dana.", important: true, daysAgo: 2 }],
  },
  {
    category: "TREE_PLANTING",
    status: "OPEN",
    title: (_c, street) => `Sadnja drveća uz ulicu ${street}`,
    description: (_c, street) =>
      `Uz ulicu ${street} ima praznih mjesta u drvoredu. Predlažemo da zajedno zasadimo nove sadnice i brinemo o njima prvo ljeto. ` +
      "Prikupljamo podršku komšija prije nego što dogovorimo datum i sadnice.",
    goal: "Popuniti prazna mjesta u drvoredu i zalijevati sadnice prvo ljeto",
    when: null,
    createdDaysAgo: 4,
    endorsed: false,
    supporters: 8,
    participants: 4,
    updates: [],
  },
  {
    category: "PLAYGROUND",
    status: "COMPLETED",
    title: (_c, _s, unit) => `Farbanje klupa i ograde na igralištu: ${unit}`,
    description: (_c, _s, unit) =>
      `Igralište u naselju ${unit} dobilo je novu boju na klupama i ogradi. Akcija je završena, a ovdje ostaje zapis o njoj.`,
    goal: "Obojiti klupe i ogradu na dječijem igralištu",
    when: { days: -12, hour: 9, hours: 4 },
    createdDaysAgo: 30,
    endorsed: false,
    supporters: 11,
    participants: 7,
    updates: [{ body: "Hvala svima koji su došli! Klupe i ograda su obojene, a ostatak boje smo predali kućnom savjetu.", important: true, daysAgo: 11 }],
  },
];

const SMALL_CITY_PLAN: Plan = {
  category: "VOLUNTEERING",
  status: "OPEN",
  title: (c) => `Volonteri za pomoć starijim komšijama u ${c.grammar.loc}`,
  description: () =>
    "Tražimo volontere koji mogu jednom sedmično pomoći starijim komšijama: kupovina, odlazak u apoteku ili kratka šetnja. " +
    "Kada se prijavi dovoljno ljudi, dogovaramo raspored.",
  goal: "Okupiti barem deset volontera za sedmičnu pomoć",
  when: null,
  createdDaysAgo: 6,
  endorsed: false,
  supporters: 5,
  participants: 3,
  updates: [],
};

export async function seedInitiatives(db: PrismaClient, now: Date): Promise<{ skipped: boolean; existing: number; initiatives: number; supports: number; participants: number }> {
  const existing = await db.citizenInitiative.count({ where: { isDemo: true } });
  if (existing > 0) return { skipped: true, existing, initiatives: 0, supports: 0, participants: 0 };

  const rng = new Rng(20261206);
  const at = (days: number, hour: number) => new Date(withLocalMinutes(now.getTime() + days * DAY, hour * 60));
  let initiatives = 0;
  let supports = 0;
  let participants = 0;

  for (const [index, c] of SEED_CITIES.entries()) {
    const city = await db.city.findUnique({ where: { slug: c.slug }, select: { id: true } });
    if (!city) continue;
    const emails = SEED_CITIZENS.filter((p) => p.city === c.slug).map((p) => p.email);
    const people = await db.user.findMany({ where: { email: { in: emails }, status: "ACTIVE" }, select: { id: true }, orderBy: { email: "asc" } });
    if (people.length < 2) continue;
    const coordinator = SEED_INSTITUTIONS.find((x) => x.city === c.slug && x.isCoordinator);
    const endorser = coordinator ? await db.institution.findUnique({ where: { slug: coordinator.slug }, select: { id: true } }) : null;
    const plans = index < 3 ? LARGE_CITY_PLANS : [SMALL_CITY_PLAN];

    for (const [k, plan] of plans.entries()) {
      const r = rng.fork(`${c.slug}:${k}`);
      const street = c.streets[(k * 3 + 1) % c.streets.length] ?? c.name;
      const unitData = c.units[(k + 1) % c.units.length];
      const unit = unitData?.name ?? c.name;
      const [organizer, ...others] = r.shuffle(people);
      if (!organizer) continue;
      const backers = r.sample(others, Math.min(plan.supporters, others.length));
      const joiners = r.sample(others, Math.min(plan.participants, others.length));
      const createdAt = new Date(now.getTime() - plan.createdDaysAgo * DAY - r.int(1, 8) * HOUR);
      const start = plan.when ? at(plan.when.days, plan.when.hour) : null;
      const end = plan.when && start ? new Date(start.getTime() + plan.when.hours * HOUR) : null;
      const point = unitData ? { lat: unitData.lat + r.float(-0.002, 0.002), lng: unitData.lng + r.float(-0.002, 0.002) } : null;

      const created = await db.citizenInitiative.create({
        data: {
          cityId: city.id,
          organizerId: organizer.id,
          category: plan.category,
          title: plan.title(c, street, unit),
          description: plan.description(c, street, unit),
          goal: plan.goal,
          latitude: point?.lat ?? null,
          longitude: point?.lng ?? null,
          addressText: plan.category === "VOLUNTEERING" ? null : street,
          eventStartAt: start,
          eventEndAt: end,
          status: plan.status,
          supportCount: backers.length,
          participantCount: joiners.length,
          endorsedByInstitutionId: plan.endorsed && endorser ? endorser.id : null,
          endorsedAt: plan.endorsed && endorser ? new Date(createdAt.getTime() + 2 * DAY) : null,
          isDemo: true,
          createdAt,
        },
        select: { id: true },
      });
      const joinedAt = (n: number) => new Date(createdAt.getTime() + (n + 1) * 5 * HOUR);
      await db.initiativeSupport.createMany({ data: backers.map((u, n) => ({ initiativeId: created.id, userId: u.id, createdAt: joinedAt(n) })) });
      await db.initiativeParticipant.createMany({ data: joiners.map((u, n) => ({ initiativeId: created.id, userId: u.id, createdAt: joinedAt(n) })) });
      for (const u of plan.updates) {
        await db.initiativeUpdate.create({
          data: { initiativeId: created.id, authorId: organizer.id, body: u.body, isImportant: u.important, createdAt: new Date(now.getTime() - u.daysAgo * DAY) },
        });
      }
      initiatives++;
      supports += backers.length;
      participants += joiners.length;
    }
  }
  return { skipped: false, existing: 0, initiatives, supports, participants };
}
