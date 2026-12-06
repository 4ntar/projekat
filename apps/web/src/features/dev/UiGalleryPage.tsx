// Development-only component gallery for visual QA (docs/TESTING.md §8). Never part of production builds.
import { CATEGORY_CATALOG, REPORT_STATUSES, type ReportCard } from "@mojgrad/shared";
import { CircleCheckBig, Inbox, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { BrandMark, Logo } from "@/components/brand/Logo";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { KpiTile } from "@/components/patterns/KpiTile";
import { PageHeader, SectionHeader } from "@/components/patterns/PageHeader";
import { ReportFeedCard, ReportResolvedCard, ReportRowCard } from "@/components/patterns/ReportCard";
import { StatusPill } from "@/components/patterns/StatusPill";
import { SupportCapsule, type VoteValue } from "@/components/patterns/SupportCapsule";
import { Timeline } from "@/components/patterns/Timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";

const NOW = new Date("2026-11-29T12:00:00Z");

const fixture = (over: Partial<ReportCard>): ReportCard => ({
  id: "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a11",
  number: 10042,
  ref: "SA-10042",
  title: "Ne radi ulična rasvjeta na pješačkom prelazu kod škole",
  city: { slug: "sarajevo", name: "Sarajevo" },
  category: { id: "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a12", slug: "javna-rasvjeta", name: "Pokvarena javna rasvjeta", iconKey: "streetlight", group: "LIGHTING" },
  status: "IN_PROGRESS",
  statusChangedAt: "2026-11-28T09:00:00Z",
  severity: "HIGH",
  location: { lat: 43.85, lng: 18.39, addressText: "Zmaja od Bosne 12", adminUnit: { id: "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a13", name: "Novo Sarajevo" } },
  coverImage: null,
  imageCount: 0,
  support: { up: 18, down: 2, net: 16 },
  myVote: null,
  commentCount: 4,
  followerCount: 9,
  isSaved: false,
  isFollowing: false,
  author: { kind: "anonymous" },
  assignment: null,
  createdAt: "2026-11-29T08:40:00Z",
  resolvedAt: null,
  isDemo: true,
  ...over,
});

function Swatch({ name, className }: { name: string; className: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`size-10 rounded-md border border-black/5 ${className}`} />
      <span className="text-caption font-medium">{name}</span>
    </div>
  );
}

export function UiGalleryPage() {
  const [vote, setVote] = useState<VoteValue>(null);
  const [saved, setSaved] = useState(false);
  const base = { up: 18, down: 2 };
  const up = base.up + (vote === 1 ? 1 : 0);
  const down = base.down + (vote === -1 ? 1 : 0);
  const reports = [
    fixture({ myVote: vote, support: { up, down, net: up - down }, isSaved: saved }),
    fixture({
      number: 10043,
      title: "Duboka udarna rupa na kolovozu ispred autobuskog stajališta",
      status: "SUBMITTED",
      category: { id: "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a14", slug: "udarne-rupe", name: "Udarne rupe", iconKey: "pothole", group: "ROADS_TRAFFIC" },
      support: { up: 3, down: 0, net: 3 },
      createdAt: "2026-11-27T16:20:00Z",
    }),
    fixture({
      number: 10044,
      title: "Prepuni kontejneri pored parka već četiri dana",
      status: "RESOLVED",
      category: { id: "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a15", slug: "neodvezen-otpad", name: "Neodvezen otpad", iconKey: "bin-full", group: "WASTE" },
      support: { up: 41, down: 3, net: 38 },
      assignment: { institution: { slug: "komunalna-sluzba-sarajevo", name: "Komunalna služba — Sarajevo", logoUrl: null, verification: "SIMULATED" }, department: null },
      createdAt: "2026-11-20T10:00:00Z",
      resolvedAt: "2026-11-24T10:00:00Z",
    }),
  ];

  return (
    <div className="mx-auto max-w-[75rem] space-y-14 px-4 py-8 sm:px-6 xl:px-8">
      <title>UI galerija · MojGrad.ba (dev)</title>
      <PageHeader
        eyebrow="Samo za razvoj"
        title="UI galerija"
        description="Sve komponente dizajn sistema u svim stanjima, za vizuelnu provjeru na 390, 768, 1440 i 1920 px."
        actions={<SimulationBadge />}
      />

      <section aria-labelledby="g-brand">
        <SectionHeader id="g-brand" title="Brend" />
        <div className="flex flex-wrap items-center gap-8 rounded-lg border border-ink-200 bg-surface p-6">
          <Logo />
          <div className="rounded-lg bg-ink-900 p-4">
            <Logo inverse />
          </div>
          <BrandMark className="size-12" />
        </div>
      </section>

      <section aria-labelledby="g-color">
        <SectionHeader id="g-color" title="Boje" description="Paleta i statusni tokeni (tekst ≥ 4.5:1)." />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          <Swatch name="brand-600 primary" className="bg-brand-600" />
          <Swatch name="ink-900 forest" className="bg-ink-900" />
          <Swatch name="ink-50 background" className="bg-ink-50" />
          <Swatch name="ink-700 muted text" className="bg-ink-700" />
          <Swatch name="ink-900 text" className="bg-ink-900" />
          <Swatch name="cream-100 warm" className="bg-cream-100" />
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {REPORT_STATUSES.map((s) => (
            <StatusPill key={s} status={s} />
          ))}
        </div>
      </section>

      <section aria-labelledby="g-type">
        <SectionHeader id="g-type" title="Tipografija" />
        <div className="space-y-3 rounded-lg border border-ink-200 bg-surface p-6">
          <p className="font-display text-display-xl">Zajedno za ljepše Sarajevo.</p>
          <p className="font-display text-display">Bolji grad počinje od nas</p>
          <p className="text-h1">Naslov stranice H1</p>
          <p className="text-h2">Sekcija H2 · čćžšđ ČĆŽŠĐ</p>
          <p className="text-h3">Podsekcija H3</p>
          <p className="text-title">Naslov kartice (title)</p>
          <p className="text-body-lg">Uvodni tekst: prijavi probleme, podrži promjene i učestvuj.</p>
          <p className="text-body">Osnovni tekst za čitanje, 16 px sa visinom reda 1.5.</p>
          <p className="text-body-sm text-muted-foreground">Sekundarni tekst, 14 px, kontrast 5.6:1.</p>
          <p className="text-caption text-muted-foreground">Natpis · prije 3 sata</p>
          <p className="text-overline text-muted-foreground uppercase">Nadnaslov</p>
          <p className="font-display text-kpi tabular">1.284</p>
        </div>
      </section>

      <section aria-labelledby="g-buttons">
        <SectionHeader id="g-buttons" title="Dugmad" />
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-ink-200 bg-surface p-6">
          <Button>
            <Plus aria-hidden="true" strokeWidth={2.5} />
            Prijavi problem
          </Button>
          <Button variant="secondary">Istraži mapu</Button>
          <Button variant="subtle">Prati</Button>
          <Button variant="tertiary">Odustani</Button>
          <Button variant="danger">
            <Trash2 aria-hidden="true" />
            Obriši
          </Button>
          <Button variant="link">Pogledaj sve</Button>
          <Button loading>Šaljem</Button>
          <Button disabled>Onemogućeno</Button>
          <Button size="sm" variant="secondary">
            Malo (36 px)
          </Button>
          <Button size="lg">Veliko (52 px)</Button>
          <Button size="icon" variant="secondary" aria-label="Pretraži">
            <Search aria-hidden="true" />
          </Button>
        </div>
        <div className="mt-3 inline-flex rounded-lg bg-ink-900 p-4">
          <Button variant="inverse">Na tamnoj podlozi</Button>
        </div>
      </section>

      <section aria-labelledby="g-forms">
        <SectionHeader id="g-forms" title="Forme" />
        <div className="grid grid-cols-1 gap-6 rounded-lg border border-ink-200 bg-surface p-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="g-title">Naslov prijave</Label>
            <Input id="g-title" placeholder="Npr. Ne radi ulična rasvjeta kod škole" />
            <p className="text-caption text-muted-foreground">8–120 znakova</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-err">S greškom</Label>
            <Input id="g-err" aria-invalid defaultValue="Rupa" aria-describedby="g-err-msg" />
            <p id="g-err-msg" className="text-caption font-medium text-danger-fg">
              Naslov mora imati najmanje 8 znakova.
            </p>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="g-desc">Opis</Label>
            <Textarea id="g-desc" placeholder="Šta se dešava, od kada, i da li postoji opasnost?" />
          </div>
          <div className="space-y-2">
            <Label>Grad</Label>
            <Select defaultValue="sarajevo">
              <SelectTrigger aria-label="Grad">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["Sarajevo", "Tuzla", "Banja Luka", "Mostar", "Zenica"].map((c) => (
                  <SelectItem key={c} value={c.toLowerCase().replace(" ", "-")}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col justify-end gap-4">
            <div className="flex items-center gap-3">
              <Checkbox id="g-anon" />
              <Label htmlFor="g-anon">Objavi anonimno</Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="g-notify" defaultChecked />
              <Label htmlFor="g-notify">Obavijesti o promjeni statusa</Label>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="g-cats">
        <SectionHeader id="g-cats" title="Kategorije" description="17 kategorija u 8 porodica, vlastiti glifovi na Lucide mreži." />
        <div className="mb-4 flex flex-wrap gap-3 rounded-lg border border-ink-200 bg-surface p-4">
          {CATEGORY_CATALOG.map((c) => (
            <CategoryGlyph key={c.slug} iconKey={c.iconKey} group={c.group} size="lg" label={c.name} />
          ))}
        </div>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_CATALOG.map((c) => (
            <li key={c.slug} className="flex items-center gap-3 rounded-lg border border-ink-200 bg-surface p-3">
              <CategoryGlyph iconKey={c.iconKey} group={c.group} />
              <div className="min-w-0">
                <p className="truncate text-body-sm font-semibold">{c.name}</p>
                <p className="truncate text-caption text-muted-foreground">{c.examples}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="g-cards">
        <SectionHeader id="g-cards" title="Kartice prijava" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <ReportFeedCard report={reports[0]!} now={NOW} onVote={setVote} onToggleSave={() => setSaved((s) => !s)} />
          <ReportFeedCard report={reports[1]!} now={NOW} voteDisabledReason="Prijavi se da bi glasao/la." />
          <ReportResolvedCard report={reports[2]!} daysToResolve={4} />
        </div>
        <div className="mt-6 max-w-md space-y-1 rounded-lg border border-ink-200 bg-surface p-2">
          <ReportRowCard report={reports[0]!} now={NOW} selected asLink={false} />
          <ReportRowCard report={reports[1]!} now={NOW} asLink={false} />
        </div>
      </section>

      <section aria-labelledby="g-support">
        <SectionHeader id="g-support" title="Podrška zajednice" />
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-ink-200 bg-surface p-6">
          <SupportCapsule up={up} down={down} myVote={vote} onVote={setVote} />
          <SupportCapsule up={5} down={1} myVote={null} disabledReason="Ovo je tvoja prijava." />
          <SupportCapsule up={12} down={0} myVote={1} size="sm" />
        </div>
      </section>

      <section aria-labelledby="g-kpi">
        <SectionHeader id="g-kpi" title="KPI" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiTile label="Aktivni problemi" value="214" delta={{ ratio: -0.08, better: "down", comparedTo: "u odnosu na prošli mjesec" }} methodology="Prijave u statusima Zaprimljeno, U razmatranju, Potvrđeno, Planirano, Radovi u toku i Ponovo otvoreno." />
          <KpiTile label="Riješeno ovaj mjesec" value="63" delta={{ ratio: 0.21, better: "up", comparedTo: "u odnosu na prošli mjesec" }} />
          <KpiTile label="Medijalno vrijeme rješavanja" value="4,5 dana" sublabel="N = 63 riješene prijave" delta={{ ratio: null, better: "down", comparedTo: "" }} />
          <KpiTile label="Stopa rješavanja" value="68 %" tone="warm" icon={<CircleCheckBig className="size-4 text-success-fg" aria-hidden="true" />} />
        </div>
      </section>

      <section aria-labelledby="g-timeline">
        <SectionHeader id="g-timeline" title="Tok prijave" />
        <div className="max-w-xl rounded-lg border border-ink-200 bg-surface p-6">
          <Timeline
            entries={[
              { id: "1", status: "SUBMITTED", at: "2026-11-25T08:40:00Z", actor: "Anonimno" },
              { id: "2", status: "VERIFIED", at: "2026-11-25T13:10:00Z", actor: "Služba za javnu rasvjetu — Sarajevo", official: true, reason: "Problem potvrđen na terenu. Dodijeljeno ekipi za održavanje." },
              { id: "3", status: "IN_PROGRESS", at: "2026-11-28T09:00:00Z", actor: "Služba za javnu rasvjetu — Sarajevo", official: true },
            ]}
            next="RESOLVED"
          />
        </div>
      </section>

      <section aria-labelledby="g-states">
        <SectionHeader id="g-states" title="Stanja" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-ink-200 bg-surface">
            <EmptyState icon={Inbox} title="Nema prijava u ovoj kategoriji" description="To je dobra vijest. Promijeni filtere ili prijavi novi problem." action={<Button variant="secondary">Promijeni filtere</Button>} />
          </div>
          <div className="rounded-lg border border-ink-200 bg-surface">
            <ErrorState error={new ApiError(503, "SERVICE_UNAVAILABLE", { requestId: "0193b6c2-6f0e-7d2a" })} onRetry={() => undefined} />
          </div>
          <div className="space-y-3 rounded-lg border border-ink-200 bg-surface p-4">
            <Skeleton className="aspect-[4/3] w-full rounded-lg" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </section>

      <section aria-labelledby="g-overlays">
        <SectionHeader id="g-overlays" title="Dijalozi, paneli, obavijesti" />
        <div className="flex flex-wrap gap-3 rounded-lg border border-ink-200 bg-surface p-6">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Otvori dijalog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Prijavi se za nastavak</DialogTitle>
                <DialogDescription>Za prijavu problema potreban je nalog. Traje manje od minute.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="secondary">Registruj se</Button>
                <Button>Prijavi se</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <ConfirmDialog
            trigger={<Button variant="secondary">Potvrdi akciju</Button>}
            title="Označiti kao „Radovi u toku“?"
            description="Autor i 9 pratilaca prijave dobit će obavijest o promjeni statusa."
            confirmLabel="Promijeni status"
            onConfirm={() => new Promise((r) => setTimeout(r, 800))}
          />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="secondary">Panel filtera</Button>
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Filteri</SheetTitle>
                <SheetDescription>Suzi prikaz po statusu i kategoriji.</SheetDescription>
              </SheetHeader>
              <SheetBody className="flex flex-wrap gap-2">
                {REPORT_STATUSES.slice(0, 6).map((s) => (
                  <StatusPill key={s} status={s} size="sm" />
                ))}
              </SheetBody>
              <SheetFooter>
                <Button variant="secondary" className="flex-1">
                  Poništi
                </Button>
                <Button className="flex-1">Prikaži 47 prijava</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
          <Button variant="secondary" onClick={() => toast.success("Prijava je sačuvana", { description: "Pronađi je u Profil → Sačuvano." })}>
            Toast
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Neutralno</Badge>
            <Badge variant="brand">Službeno</Badge>
            <Badge variant="warm">Toplo</Badge>
            <Badge variant="outline">Obris</Badge>
            <Badge variant="danger">Hitno</Badge>
          </div>
        </div>
      </section>
    </div>
  );
}

export { UiGalleryPage as Component };
