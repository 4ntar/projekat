// Demo news and official announcements (owner decision Q4: no external feeds). Everything here is
// fictional and flagged is_demo; the UI labels it "Demo" and simulated institutions "Simulacija".
// Re-runnable: the source is found by name, articles are upserted by URL hash (dates refreshed), and
// demo announcements are recreated so their validity windows stay current. Staff-written
// announcements (is_demo = false) are never touched.
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { SEED_CITIES } from "./data/cities.ts";
import { SEED_INSTITUTIONS } from "./data/institutions.ts";
import { DAY, HOUR, withLocalMinutes } from "./local-time.ts";

const DEMO_SOURCE = "MojGrad.ba demo vijesti";

/** Fictional, generic civic stories. No numbers, no real people, no performance claims. */
const CITY_NEWS: { slug: string; title: (loc: string) => string; excerpt: string; daysAgo: number }[] = [
  {
    slug: "igraliste",
    title: (loc) => `Komšije u ${loc} zajedno uredile dječije igralište`,
    excerpt: "Grupa roditelja je u subotu ofarbala klupe i očistila pijesak. Akcija je dogovorena nakon prijave o oštećenoj ljuljački.",
    daysAgo: 2,
  },
  {
    slug: "sadnja",
    title: (loc) => `U ${loc} počinje sezona sadnje drveća`,
    excerpt: "Komunalna služba najavljuje sadnju novih stabala uz šetališta. Lokacije možeš predložiti prijavom u kategoriji Zelene površine.",
    daysAgo: 6,
  },
  {
    slug: "rasvjeta",
    title: (loc) => `Šta znači kada je prijava rasvjete u ${loc} „Planirana“`,
    excerpt: "Status Planirano znači da je popravka uvrštena u plan radova. Očekivani rok se prikazuje na stranici prijave čim ga služba unese.",
    daysAgo: 11,
  },
];
const LARGE_CITY_NEWS: typeof CITY_NEWS = [
  {
    slug: "biciklisti",
    title: (loc) => `Biciklisti u ${loc} predlažu nove trake`,
    excerpt: "Udruženje biciklista prikuplja prijedloge za sigurnije dionice. Prijave o oštećenim trakama pomažu da se problemi vide na mapi.",
    daysAgo: 4,
  },
  {
    slug: "deponije",
    title: (loc) => `Kako prepoznati divlju deponiju i prijaviti je u ${loc}`,
    excerpt: "Fotografija iz više uglova i tačna lokacija olakšavaju odvoz. Ne diraj otpad koji može biti opasan.",
    daysAgo: 9,
  },
];
const GENERAL_NEWS: typeof CITY_NEWS = [
  {
    slug: "vodic",
    title: () => "Kratki vodič: kako napisati prijavu koju služba brzo riješi",
    excerpt: "Jasna fotografija, pin na tačnom mjestu i opis u dvije rečenice su sasvim dovoljni.",
    daysAgo: 3,
  },
];

const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export async function seedNews(db: PrismaClient, now: Date): Promise<{ articles: number; announcements: number }> {
  let source = await db.newsSource.findFirst({ where: { name: DEMO_SOURCE }, select: { id: true } });
  source ??= await db.newsSource.create({
    data: {
      name: DEMO_SOURCE,
      type: "DEMO",
      displayMode: "HEADLINE_EXCERPT",
      permissionStatus: "NOT_REQUIRED",
      permissionNote: "Izmišljene demo vijesti za demonstraciju platforme. Nisu preuzete ni s jednog izvora.",
      isActive: true,
      isDemo: true,
      lastSuccessAt: now,
    },
    select: { id: true },
  });

  const cities = await db.city.findMany({ select: { id: true, slug: true } });
  const cityId = new Map(cities.map((c) => [c.slug, c.id]));
  let articles = 0;
  const upsertArticle = async (key: string, city: string | null, title: string, excerpt: string, publishedAt: Date) => {
    const url = `demo://mojgrad.ba/vijesti/${key}`;
    await db.newsArticle.upsert({
      where: { urlHash: hash(url) },
      create: { sourceId: source.id, cityId: city ? (cityId.get(city) ?? null) : null, url, urlHash: hash(url), title, excerpt, publishedAt, isDemo: true },
      update: { title, excerpt, publishedAt },
    });
    articles++;
  };
  for (const [i, c] of SEED_CITIES.entries()) {
    const list = i < 3 ? [...CITY_NEWS, ...LARGE_CITY_NEWS] : CITY_NEWS;
    for (const n of list) await upsertArticle(`${c.slug}/${n.slug}`, c.slug, n.title(c.grammar.loc), n.excerpt, new Date(now.getTime() - n.daysAgo * DAY - (i + 1) * HOUR));
  }
  for (const n of GENERAL_NEWS) await upsertArticle(`opste/${n.slug}`, null, n.title(""), n.excerpt, new Date(now.getTime() - n.daysAgo * DAY));

  // Announcements come from each city's simulated coordinator and communal service. Times are local
  // wall-clock hours (Europe/Sarajevo) so the text ("od 9 do 14 sati") matches the shown window.
  await db.officialAnnouncement.deleteMany({ where: { isDemo: true } });
  let announcements = 0;
  const admin = await db.user.findFirst({ where: { role: "SUPER_ADMIN" }, select: { id: true } });
  const at = (days: number, hour: number, minute = 0) => new Date(withLocalMinutes(now.getTime() + days * DAY, hour * 60 + minute));
  for (const c of SEED_CITIES) {
    const id = cityId.get(c.slug);
    if (!id) continue;
    const coordinator = SEED_INSTITUTIONS.find((x) => x.city === c.slug && x.isCoordinator);
    const communal = SEED_INSTITUTIONS.find((x) => x.city === c.slug && x.slug.startsWith("komunalna-sluzba"));
    const insts = await db.institution.findMany({ where: { slug: { in: [coordinator?.slug ?? "", communal?.slug ?? ""] } }, select: { id: true, slug: true } });
    const bySlug = new Map(insts.map((x) => [x.slug, x.id]));
    const street = (k: number) => c.streets[k % c.streets.length] ?? c.name;
    const unit = c.units.find((u) => u.type === "LOCAL_COMMUNITY")?.name ?? c.name;
    const items = [
      { inst: coordinator?.slug, type: "ROAD_CLOSURE" as const, title: `Privremena zabrana saobraćaja: ${street(0)}`, body: `Zbog sanacije kolovoza dio ulice ${street(0)} zatvoren je za saobraćaj. Obilazak je označen susjednim ulicama, a pješački prolaz je osiguran. Molimo vozače za strpljenje.`, area: street(0), from: at(-1, 7), until: at(2, 18), published: at(-2, 14, 10) },
      { inst: communal?.slug, type: "UTILITY_OUTAGE" as const, title: `Prekid snabdijevanja vodom: ${unit}`, body: `Zbog radova na vodovodnoj mreži u naselju ${unit} sutra će doći do prekida u snabdijevanju vodom od 9 do 14 sati. Preporučujemo da na vrijeme obezbijedite potrebnu količinu vode.`, area: unit, from: at(1, 9), until: at(1, 14), published: at(-1, 13, 20) },
      { inst: communal?.slug, type: "PLANNED_WORKS" as const, title: `Orezivanje stabala: ${street(3)}`, body: `Planirano je orezivanje suhih grana duž ulice ${street(3)}, svakog dana od 8 do 16 sati. Tokom radova parking uz trotoar neće biti dostupan.`, area: street(3), from: at(5, 8), until: at(9, 16), published: at(-1, 10, 45) },
      { inst: coordinator?.slug, type: "COMMUNITY_EVENT" as const, title: "Akcija uređenja zelenih površina", body: `Pozivamo građane na zajedničku akciju čišćenja i uređenja zelenih površina u naselju ${unit}, od 10 do 14 sati. Rukavice i vreće obezbjeđuje komunalna služba.`, area: unit, from: at(4, 10), until: at(4, 14), published: at(-3, 12) },
      { inst: coordinator?.slug, type: "GENERAL" as const, title: `Radovi na trotoaru: ${street(5)}`, body: `Zbog sanacije trotoara u ulici ${street(5)} pješaci koriste suprotnu stranu ulice. Hvala građanima na strpljenju i prijavama koje su pomogle da se problem uoči.`, area: street(5), from: at(-12, 8), until: at(-5, 16), published: at(-13, 14) },
      // Without dates: the board's „Ostala obavještenja" (Phase 14.3). It describes only what the app does.
      { inst: coordinator?.slug, type: "GENERAL" as const, title: "Kako pratiti prijavu komunalnog problema", body: "Svaka prijava na MojGrad.ba ima javnu stranicu sa statusom i službenim odgovorima. Ako pratite prijavu, dobit ćete obavijest kada joj se promijeni status.", area: null, from: null, until: null, published: at(-6, 9, 30) },
    ];
    for (const a of items) {
      const institutionId = a.inst ? bySlug.get(a.inst) : undefined;
      if (!institutionId) continue;
      const author = await db.institutionMembership.findFirst({ where: { institutionId, revokedAt: null }, select: { userId: true } });
      const authorId = author?.userId ?? admin?.id;
      if (!authorId) continue;
      await db.officialAnnouncement.create({
        data: { institutionId, cityId: id, authorId, type: a.type, title: a.title, body: a.body, affectedArea: a.area, validFrom: a.from, validUntil: a.until, publishedAt: a.published, isDemo: true, pushPending: false },
      });
      announcements++;
    }
  }
  return { articles, announcements };
}
