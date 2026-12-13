# Performance (Phase 10)

Measured on 2026-11-30 / 2026-12-01. Every number below was produced by the commands in
[How to reproduce](#how-to-reproduce); nothing is estimated. Lab numbers, not field data.

**Machine:** AMD Ryzen 7 260 (Radeon 780M), 15.3 GB RAM, Windows 11 Home, Node 24.21.0,
Google Chrome 158.0.8127.37, PostgreSQL 17.12 in Docker Desktop. Builds: production `vite build`
served by `vite preview`, with the blank local map tile (`VITE_MAP_TILE_URL=/test-tiles/…`, CLAUDE.md
rule 5: no OpenStreetMap tiles in automated measurements).

## 1. Bundle budgets (ARCHITECTURE §8.8)

`node apps/web/scripts/bundle-report.mjs` (gzip level 9, from the Vite build manifest; a route's
"extra" is what it adds on top of the entry). Since 2026-12-06 CI's `build` job runs it with `--strict`, which
fails the job when a budget is exceeded (NFR-PERF-03); that step has not run on GitHub yet.

| Budget item | Start of Phase 10 | End of Phase 10 | After Phase 12.1 | After Phase 12.2 | After Phase 12.3 | After the bundle pass (2026-12-06) | After Phase 14.2 (2026-12-11) | After the catalogue split (2026-12-11) | After Phase 14.3 (2026-12-11) | After Phase 14.4 (2026-12-12) | After Phase 14.5 (2026-12-13) | After Phase 14.6 (2026-12-13) | After Phase 15.1 (2026-12-13) | After Phase 15.2 (2026-12-13) | Now (2026-12-13, after Phase 15.3) | Budget | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Entry JS + home route (`/:city`) | 299 kB (entry 270 + home 29) | 217.7 kB | 222.0 kB (entry 196.0 JS + 23.9 CSS) | 222.5 kB (entry 196.6 JS + 24.2 CSS) | 223.1 kB (entry 197.1 JS + 24.2 CSS) | 197.8 kB (entry 177.8 JS + home 20.0 JS) | 199.4 kB (entry 179.3 JS + home 20.1 JS) | 188.5 kB (entry 167.8 JS + home 20.7 JS) | 186.1 kB (entry 168.4 JS + home 17.7 JS) | 186.7 kB (entry 169.0 JS + home 17.6 JS) | 187.2 kB (entry 169.7 JS + home 17.6 JS) | 187.3 kB (entry 169.8 JS + home 17.5 JS) | 188.2 kB (entry 170.6 JS + home 17.6 JS) | 188.2 kB (entry 170.6 JS + home 17.6 JS) | **188.4 kB** (entry 170.8 JS + home 17.6 JS) | 200 kB | within, 11.6 kB to spare |
| Map route, extra JS + CSS | 82.3 kB | 83.3 kB | 84.2 kB | 87.7 kB | 87.7 kB | 81.5 kB | 81.5 kB | 83.0 kB | 83.0 kB | 82.9 kB | 83.5 kB | 83.4 kB | 83.5 kB | 83.5 kB | **83.4 kB** | 90 kB | within |
| Analytics route, extra JS + CSS | 131.4 kB | 132.1 kB | 132.4 kB | 133.0 kB | 132.9 kB | 127.2 kB | 127.3 kB | 128.9 kB | 128.9 kB | 128.9 kB | 128.8 kB | 128.8 kB | 128.6 kB | 128.6 kB | **128.6 kB** | 130 kB | within, 1.4 kB to spare |
| Workspace command centre (`/radni-prostor`), extra JS + CSS | — | — | — | — | — | — | — | — | — | — | 68.0 kB | 68.0 kB | 68.2 kB | 69.0 kB | **69.8 kB** | 75 kB | within, 5.2 kB to spare |
| CSS total | 29.8 kB | 30.4 kB | 30.5 kB | 30.8 kB | 30.8 kB | 30.9 kB | 31.2 kB | 31.2 kB | 31.2 kB | 31.3 kB | 31.5 kB | 31.5 kB | 31.5 kB | 31.6 kB | **31.6 kB** | 35 kB | within |

The first row adds the entry's JS and the JS the home route needs on top of it; CSS has its own row. In the
three columns from Phase 12.1 to Phase 12.3 the brackets give the entry's JS and its CSS, which are not the
two parts of that sum (the home route's JS was 26.0 kB after Phase 12.3).

Phase 15.3 (worker accounts made by the municipality, ADR 030) adds 0.2 kB to the entry JS (170.6 → 170.8 kB): the
first-sign-in gate in `RootLayout` and its path in the home rules (`homePathFor`, `homeAfterSignIn`). The page itself
(`/prva-prijava`) loads lazily. The command centre grows 0.8 kB (69.0 → 69.8 kB): it loads the field-work strings
(`i18n/areas/work`, through `WorkStatePill`), which now also hold „Dodaj radnika“, the password dialog and the first
sign-in (8.3 → 10.9 kB before compression). The map route measured 0.1 kB less (83.5 → 83.4 kB), not traced; the
other rows are unchanged.

Phase 15.2 (a municipality's area and „Uvid“, ARCHITECTURE §10.6) adds 0.8 kB to the command centre (68.2 → 69.0 kB:
the „Moje područje“ card and the area's lists) and 0.1 kB of CSS; the entry is unchanged.

Phase 15.1 (each role in its own interface, ADR 029) adds 0.8 kB to the entry JS (169.8 → 170.6 kB): the role-aware
shell for `/aktivnosti` and `/postavke` (`layouts/RoleShell.tsx`, which loads the workspace and worker shells lazily),
the public-view bar, the `CitizenOnly` guard and the role checks in the public navigation sit in the entry. The
worker app's shell loads with `/zadaci`. The command centre grows 0.2 kB (its header's notifications, settings and
sign-out). The analytics route measured 0.2 kB less (128.8 → 128.6 kB) and the map route 0.1 kB more, not traced.

Phase 14.6 (Web Push) adds 0.1 kB to the entry JS (169.7 → 169.8 kB): signing out and deleting the account now also
unsubscribe the browser (`features/push/forget.ts`), so that module sits in the entry. The rest of the push code loads
with the settings page, which is 78.1 kB over the entry with its push section (the page was not measured before this
phase, so its growth is not known). The push handlers are a separate script, `public/push-sw.js` (1.3 kB gzip, 2.8 kB raw), which the
service worker imports and which is not precached. The map route measured 0.1 kB less (83.5 → 83.4 kB), not traced.

Phase 14.5 (dashboards) adds 0.7 kB to the entry JS (169.0 → 169.7 kB): the leadership route and guards, the
„Pregled grada" entries in the sidebar and the profile, and the session's leadership memberships (not measured one by one).
The map route grew by 0.6 kB: its marker colours and shapes moved to modules it now shares with the command centre's map,
and shared modules sit in chunks of their own. The analytics route first grew by 1.0 kB, to 129.95 kB of 130, because the
city overview shares its trend chart, card and table toggle, and those became chunks of their own (gzip compresses each
file apart; concatenated, the five files are 0.9 kB smaller). Recharts 3.11 charts size themselves with a `responsive`
prop, so the chart dropped `ResponsiveContainer`: 128.7 kB (128.8 kB after the table fix VA-50), with the same sizing at
320 to 1920 px (checked in Chrome by resizing a loaded page). The new budget row covers the command centre (68.0 of 75 kB; like the queue page it carries the
report sheet). Its map loads only when opened, or at once from 1024 px, and adds 62.6 kB (Leaflet and the map UI). The
city overview is 16.9 kB, and the trend chart loads after it (Recharts, 115.7 kB). The overview first carried the shared zod
schemas (31 kB more) because it took its period list from the zod contracts module; the list moved to `constants.ts`.

Phase 14.4 (field workers) adds 0.6 kB to the entry JS (168.4 → 169.0 kB): its routes, the worker's navigation entry
and icon, the session's worker memberships and the notification links (not measured one by one). The home route and the map
route each moved by 0.1 kB, which was not traced. Its pages load as their own chunks, measured over the entry: „Terenski rad"
87.4 kB (it carries the report sheet, like the queue page's 66.2 kB), the worker's two pages 25.9 kB, the invitation page 13.1 kB.

Phase 14.3 took 3.0 kB off the home route: its announcements strip, with the news feed query and card
components, became the lazy „Obavještenja na snazi" chunk (`HomeBoardStrip`), which loads after the page.
The entry JS grew by 0.6 kB, with the traced logo path, the board's routes and its nav entry (not measured one by one).

Since Phase 10 the entry JS grew from 192.5 to 196.0 kB over the Google sign-in, the new logo and
Phase 12.1; the phases were not measured one by one. Phase 12.1's part of the entry is mainly its
Bosnian strings (the added catalogue lines compress to about 2.5 kB on their own, an upper estimate).
The home page's initiatives section loads as its own 0.9 kB chunk: imported directly it put the home
route at 226.0 kB. Vite's "chunks larger than 500 kB" warning is about the entry chunk (620 kB minified after Phase 12.3, 556 kB after the bundle pass).

Phase 12.2 (heat map) adds 3.5 kB to the map route (heat cells, panel, table and the shared grid helpers),
0.6 kB of JS and 0.3 kB of CSS to the entry (mainly its Bosnian strings and the heat map and attribution
rules in `index.css`), and 0.6 kB to the analytics route, which was not broken down further. The
„Mjesta s najviše prijava" card loads as its own 1.3 kB chunk after the analytics page, so it is not
in the route's figure; its labels live in a module without Leaflet, so the analytics route never loads
the map library.

Phase 12.3 (recognitions) adds 0.5 kB of JS to the entry, mainly its Bosnian strings (the added catalogue
lines compress to about 0.8 kB on their own, an upper estimate), and nothing to the budgeted routes: the map route and the CSS are unchanged, and the analytics route reads 0.1 kB less, a
route this phase did not touch (the difference was not traced). The recognitions section loads as a 1.9 kB
chunk shared by the own and the public profile, which are not budget items.

What moved the entry from 270 kB to 192.5 kB:

| Change | Effect |
|---|---|
| `packages/shared` marked `"sideEffects": false`; the Bosnian zod error map now loads with `FormField` (forms only) instead of `main.tsx` | zod and the schema barrel left the entry (−50 kB) |
| Motion's animation features loaded with `LazyMotion features={() => import(…)}` | most of `motion-dom` left the entry |
| Radix Tooltip (+ floating-ui) removed: its only use, the disabled-vote hint, is a CSS tooltip now (also a toast on tap, since touch has no hover) | −21 kB |
| Class merging with project-fitted tables (`cn build` via the `cn/vite` plugin) instead of `cn/config`'s runtime compiler | 71 kB → ~10 kB minified |
| Home heading: a 10-line `WithSlot` helper instead of react-i18next's `<Trans>` (and its HTML parser) | −4 kB on the home route |

Since the bundle pass the entry JS grew from 177.8 to 179.3 kB over the new logo, the heat map's new names
(2026-12-11) and Phase 14.2; they were not measured one by one. Phase 14.2's Bosnian strings compress to about
1.6 kB on their own (an upper estimate). The air quality code loads only with its card and page: the home card's
chunk is 1.2 kB, the page's 2.0 kB, and the parts they share 2.0 kB. With 0.6 kB left on the entry and home
route, the next phases need the catalogue split named under „Headroom" below.

### The catalogue split (2026-12-11)

The Bosnian catalogue (`src/i18n/bs.ts`) shipped whole with the entry. Eleven of its namespaces are used only by
pages that load lazily; they moved to area modules in `src/i18n/areas/` (onboarding, account, recognitions,
wizard, analytics, workspace, moderation, admin, initiatives, sources, air). An area module adds its strings to
i18next when it is imported (`src/i18n/strings.ts`), and every file that uses an area's keys imports that area
itself, so the strings are there before the file renders, whichever page loads first. A unit test fails when a
file uses an area's keys without importing it (T-I18N-01), and the app's type for keys still covers the core and
every area. The staff workspace's layout now loads lazily too, with its strings.

| Effect (gzip, measured after a production build) | Before | After |
|---|---:|---:|
| Entry JS | 179.3 kB | 167.8 kB |
| Entry JS + home route | 199.4 kB | 188.5 kB |
| Map route (the area view's labels use the analytics strings) | 81.5 kB | 83.0 kB |
| Analytics route (its strings left the entry and came here) | 127.3 kB | 128.9 kB |

The analytics route is now the tightest budget (1.1 kB to spare); its strings cannot shrink much, so a larger
analytics change needs a look at Recharts first (see „Headroom").

### The bundle pass (2026-12-06)

After Phase 12.3 two budgets were over: the entry and home route by 23.1 kB, the analytics route by 2.9 kB.
Three changes, each measured with the report above after a production build:

| Change | Effect (gzip) |
|---|---|
| The Toaster loads lazily, right after the first render. Code raises toasts through `@/lib/toast`, which holds a toast raised before the Toaster has mounted and shows it once it has. Motion moved out of the app shell into `MotionScope` (`components/effects/MotionScope.tsx`), which wraps only the onboarding walkthrough and the report wizard. The vote count roll (`AnimatedCount`) became CSS keyframes. | Entry JS 197.1 → 177.8 kB (sonner and `motion-dom` left it; measured together). Entry + home 223.1 → 211.2 kB. The map route went from 87.7 to 94.9 kB, because the vote control still loaded Motion, which the entry no longer carried. |
| The vote arrow's pop became a CSS keyframe too, so the vote control needs no Motion | Entry + home 211.2 → 197.8 kB; map route 94.9 → 81.5 kB |
| The status donut on the analytics page is drawn as SVG (`StatusDonut.tsx`) instead of Recharts' `PieChart`; the trend chart stays on Recharts | Analytics route 132.9 → 127.2 kB |

ESLint keeps it that way: importing `sonner` outside the Toaster, or Motion outside `MotionScope` and the
two pages it wraps, is an error (`eslint.config.js`). A Motion `m` component outside `MotionScope` would
also be a bug, not only a size problem: without the scope its animation features never load, so it would
stay in its initial state.

The new animations behave as before: the count rolls up or down in 200 ms, the old number leaves as an
aria-hidden copy that is removed when its animation ends, and both switches for reduced motion cut them to
an instant (`DESIGN_SYSTEM.md` §7). The donut keeps the ring (inner radius 64 %), the 2° gaps and the 4 px
rounded corners, but now starts at 12 o'clock and runs clockwise (Recharts started at 3 o'clock and ran
counter-clockwise); unit tests check that its sectors match the shares (T-ANL-DONUT-01..02).

**Headroom.** All four budgets are met. At the bundle pass the entry and home route had only 2.2 kB to spare;
since the catalogue split (above) it has 11.5 kB. Most of the entry is React 19 + React DOM, React Router 8,
TanStack Query, i18next with the core of the Bosnian catalogue and the shell. New strings for a lazily
loaded page belong in an area module, not in the core. Analytics: Recharts 3 for the trend chart is
most of the route: 287 kB minified of its own (309 kB before the donut change), plus its Redux store, immer
and the d3 modules.

## 2. PWA payload

`vite-plugin-pwa` (generateSW) precaches only the **app shell**: `index.html`, the entry JS and CSS,
the two Inter files Bosnian needs (latin + latin-ext), icons, the manifest and the Aurora image:
**12 entries, ~1.0 MB uncompressed** at the end of Phase 10 (it was 91 entries / 2.4 MB with every route chunk and all seven
font subsets). After the bundle pass (2026-12-06): 13 entries, 991 KiB; the extra entry is the Google „G" icon of the Google sign-in. Route chunks are cached on first use (cache-first, hashed file names). Runtime caching
otherwise covers only public reference data (cities, one city, categories; stale-while-revalidate).
Rules and their tests: `apps/web/src/pwa/cache-policy.ts`, T-PWA-02.

## 3. Lighthouse (NFR-PERF-01/02)

`lhci collect` (Lighthouse 13.6.0), default **mobile** preset (Moto G Power viewport, simulated slow
4G, 4× CPU), 3 runs per page, median. Production build against the seeded e2e database.

| Page | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | SI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Landing `/` | 73 | 100 | 100 | 100 | 0.9 s | 0.9 s | 1751 ms | 0.000 | 2.9 s |
| City home `/sarajevo` | 82 | 100 | 100 | 100 | 0.9 s | 0.9 s | 750 ms | 0.003 | 2.5 s |
| Map `/sarajevo/mapa` | 75 | 100 | 96 | 100 | 2.3 s | 5.2 s | 148 ms | 0.003 | 3.0 s |
| Report detail `/prijave/356` | 100 | 100 | 100 | 100 | 0.9 s | 0.9 s | 69 ms | 0.001 | 2.2 s |
| Analytics `/sarajevo/analitika` | 98 | 100 | 100 | 100 | 0.9 s | 0.9 s | 162 ms | 0.036 | 2.4 s |

Baseline at the start of the phase (same method): landing 74, home 57 (CLS 0.443), map 77, report
detail 61 (LCP 5.2 s, CLS 0.404), analytics 86 (CLS 0.172); A11y 96–100, SEO 91–92.

Targets: Perf ≥ 90 met on report detail and analytics; A11y ≥ 95, BP ≥ 90 and CLS ≤ 0.1 met on all
five pages; LCP ≤ 2.5 s met everywhere except the map.

What was fixed:

- **Layout shift.** Home: the heading skeleton was one line, the real title wraps to two on phones
  (0.418). Report detail: the footer sat in the first screen while content loaded (0.404); `main` now
  reserves a screen. Analytics: an implicit grid column sized to the longest category name widened the
  page on phones, which moved the fixed background (0.172); the lead paragraph now reserves its lines.
- **LCP.** Route loaders start the page's main request (city or report) while the route's code
  downloads, so data no longer waits for the chunk: report detail 5.2 s → 0.9 s.
- **Aurora.** The rotating swirl was a conic gradient with `blur(72px)` on a ~1500 px element; it is now a
  320 px WebP pre-blurred at build time (18.7 KB) that the compositor rotates. The grain overlay lost a
  redundant `mix-blend-multiply` (black at low alpha gives identical pixels with normal blending).
- **SEO / A11y.** `robots.txt` existed only as the SPA's HTML; contrast fixes (§5 of ACCESSIBILITY.md).

**Remaining gaps, with causes.**

- *Landing and home TBT.* The trace shows one ~410 ms main-thread task with no JavaScript in it: the
  renderer waits while the GPU process rasterizes the first frame (headless Chrome uses a software GPU).
  Lighthouse's *simulated* throttling multiplies that wait by the 4× CPU factor (~1.6 s). Measured with
  *applied* 4× CPU throttling in Chrome (Playwright, `Emulation.setCPUThrottlingRate`), long tasks block
  for **~290 ms on landing and ~500 ms on home**, and hiding the Aurora, the 3D shapes or the glass blur
  changes that only within run-to-run noise. Real phones rasterize on a hardware GPU; the honest
  statement is that the lab TBT target is not met and the cause is first-frame raster work, not script.
  (The 3D shapes were removed on 2026-12-06, ADR 022; these numbers were not re-measured since.)
- *Map LCP (5.2 s).* The LCP element is a map tile, which can only load after the map chunk
  (Leaflet), the city and the map initialise. BP 96: Lighthouse asks for higher-resolution tiles on
  high-DPR screens; requesting retina tiles would quadruple the load on the tile provider.
- *INP* is not measured yet (Lighthouse navigation mode cannot; TESTING.md §7 plans `web-vitals` in
  scripted Playwright interactions).

**Font preloading (measured, not adopted).** With `<link rel="preload">` for the two Inter files:
home Perf 82 → 83, LCP unchanged (0.9 s), CLS 0.003 → 0.000, Speed Index 2.5 → 2.8 s; report detail
unchanged except Speed Index 2.2 → 2.5 s. Preloading also makes Apple devices (which render SF Pro and
never use Inter) download ~150 kB. Not adopted.

## 4. API and query plans at ×10 and 100k reports

Synthetic data in a disposable `mojgrad_perf_test` database: the 360 seeded reports (with status
history and assignments) copied with jittered locations and timestamps shifted back in 15-day steps
(`apps/api/prisma/perf/scale-reports.sql`, refuses any other database). Sarajevo holds ~25 % of rows.
API on the same machine (`tsx`, development mode, logging off); 20 sequential requests after 3 warm-ups
(`apps/api/scripts/perf-measure.mjs`): server + database latency, not page times.

| Endpoint | ×10 (3,474) p50 / p95 ms | 100k (100,008) before fixes | 100k after fixes |
|---|---:|---:|---:|
| City detail (active count) | 5.0 / 6.1 | 20.1 / 25.8 | 16.7 / 22.3 |
| Feed, newest | 11.6 / 13.6 | 28.5 / 33.8 | 28.1 / 42.6 |
| Feed, most supported, open | 8.6 / 9.8 | 23.7 / 27.0 | 19.3 / 23.7 |
| Feed, recently resolved | 7.9 / 9.3 | 8.6 / 10.4 | 7.9 / 9.3 |
| **Feed, text search** | 28.0 / 29.7 | **479.8 / 486.8** | **33.4 / 34.8** |
| Map, whole-city bbox (2,000-point cap) | 12.8 / 39.0 | 67.9 / 75.8 | 60.1 / 69.5 |
| Report detail | 6.4 / 7.4 | 6.8 / 8.8 | 6.4 / 7.6 |
| Analytics summary, 365 d | 8.1 / 9.7 | 30.3 / 37.6 | 32.5 / 37.9 |
| Analytics time series / categories / areas / statuses | 5–7 | 20–27 | 17–28 |
| Institution profile (stats) | 13.5 / 17.6 | 37.2 / 52.9 | 38.9 / 49.2 |
| News feed | 5.9 / 6.9 | 5.8 / 7.1 | 5.2 / 6.2 |
| Workspace overview (staff) | 8.8 / 9.9 | 33.4 / 37.1 | 31.5 / 39.4 |
| **Workspace priority queue (staff)** | 71.4 / 77.0 | **117.8 / 128.1** (wrong: see below) | **80.2 / 91.8** |

Fixes:

- **Text search.** `ILIKE '%term%' OR word_similarity(q, text) >= 0.6`: the function form cannot use the
  GIN trigram index, and the OR stopped either branch from using it, so every city row was scored
  (`EXPLAIN ANALYZE`: 603 ms, 24,280 rows removed by filter). With the indexable operator
  `q <% text` (plus the explicit threshold check) Postgres uses a BitmapOr over `reports_search_trgm`:
  65 ms, same 578 rows.
- **Priority queue (correctness).** It loaded `take: 2000` rows *without ORDER BY*, then scored and
  sorted them. Above 2,000 active reports (Sarajevo has ~17k in this set) staff saw an arbitrary subset:
  the most urgent reports could be missing and the total was capped at 2,000. It now scores every
  matching report from a narrow projection (the formula stays in `@mojgrad/shared`), sorts, and loads full
  rows for the requested page only. Regression test: T-WS-QUEUE-01 (2,051 reports, urgent one inserted last).

No other query needed an index change at this volume. Re-check when a single city passes ~100k reports:
the map query and its count scan the city's rows for a whole-city bounding box.

## How to reproduce

```bash
# e2e stack (API :4100 on mojgrad_e2e, preview :4174 with test tiles). Seed it first: npx playwright test
node scripts/e2e-stack.mjs

# bundle budgets (after a build)
node apps/web/scripts/bundle-report.mjs

# Lighthouse (stack running; LH_REPORT = any seeded report number)
LH_REPORT=356 npx lhci collect && node scripts/lighthouse-summary.mjs

# query volume (disposable DB; create it like docker/postgres/init/01-roles-and-databases.sh does)
cd apps/api
node scripts/perf-env.mjs npx prisma migrate deploy && node scripts/perf-env.mjs npx prisma db seed
docker exec -i mojgrad-postgres-1 psql -U mojgrad_migrator -d mojgrad_perf_test -v copies=9 < prisma/perf/scale-reports.sql    # ×10
docker exec -i mojgrad-postgres-1 psql -U mojgrad_migrator -d mojgrad_perf_test -v copies=279 < prisma/perf/scale-reports.sql  # → ~100k
PORT=4200 APP_ORIGIN=http://localhost:4200 RATE_LIMIT_STORE=memory JOBS_ENABLED=false GEOCODER_PROVIDER=none MAIL_DRIVER=memory node scripts/perf-env.mjs npx tsx src/server.ts
npx tsx scripts/perf-measure.mjs http://localhost:4200 20
```
