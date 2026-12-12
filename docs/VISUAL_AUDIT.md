# Visual and usability audit (Phase 11, extended for Phases 12 and 14)

Protocol: `docs/TESTING.md` §8. Rubric: `docs/DESIGN_SYSTEM.md` §15 (16 anti-generic points) plus
Nielsen's 10 usability heuristics. Started 2026-12-01.

## Method

- **Capture:** `e2e/visual-capture.spec.ts` drives the e2e stack (production build, seeded
  `mojgrad_e2e`, local blank map tile, reduced motion, fonts awaited) through the page matrix as guest,
  citizen, staff, moderator and admin, at **390, 768, 1440 and 1920 px** (full-page screenshots, device
  scale factor 1), plus a **320 px** overflow pass and an offline-shell capture. All widths use plain
  viewports (touch enabled at 320/390): the first run used phone emulation at 390, but its full-page
  screenshots painted the sticky header, pill nav and skip link in the middle of the page, so those
  artifacts could not be told apart from real defects. The app's layout depends on width only.
- **Automated checks per page state** (after fonts, skeletons and finite animations have settled):
  horizontal overflow (also at 320, naming up to three culprit elements), key touch targets
  (`data-key-action`) ≥ 44 × 44 at 320/390/768, console errors, failed requests and 4xx/5xx responses
  (the not-found page's 404 is expected), axe serious/critical at 768 and 1920 (1440 and the Pixel 7
  width are covered by `e2e/a11y.spec.ts`), a text scan for raw i18n keys, raw codes, `{{`,
  `undefined`, `NaN`, `[object Object]` and Lorem ipsum (identifiers shown on purpose are `<code>` and
  skipped), and on key pages a 24-step Tab walk that fails when a focused control is covered (e.g. by
  the pill nav). Controls under 24 × 24 (WCAG 2.5.8) are listed for review.
- **Review:** `node scripts/visual-contact-sheet.mjs <tag>` builds `artifacts/visual/<tag>/index.html`
  (every page × width with its check results) and downscaled review sheets; each sheet was reviewed
  against the rubric and heuristics (dense grids via `--cols` for 768–1920). Screenshots stay in
  `artifacts/` (not committed); before/after pairs for the main fixes, made with `--compare`, are
  committed in `docs/visual-audit/`.

## Page matrix coverage

Captured: landing, about, city picker, city home (guest and signed in), map, feed (default, filtered,
empty), resolved, report detail (submitted, in progress, resolved), analytics (data; small city at 7 days),
news, institutions, institution profile, data sources, privacy, terms, login, register, forgot password,
reset and verify without a token, 404, 403, offline shell, notifications (with and without items),
profile, my reports, settings, the report wizard (all six steps and success), workspace overview,
queue, report sheet, reopen requests, announcements and the announcement editor, moderation, admin
(overview, users, institutions, audit). Since Phase 12.1 also initiatives: the list (active, past, empty
filter), the detail as guest, citizen and staff, the organiser's panel, and the start and edit forms.
Since Phase 12.2 also the heat map: the default view, the table open, and a cell picked from the table
(selected, map fitted to it); the analytics capture includes „Mjesta s najviše prijava". Since Phase 12.3
also recognitions: the citizen's profile now shows „Priznanja", plus the list of all recognitions open,
the citizen's public profile, and a profile without recognitions (the staff account). Since Phase 14.2 also air quality: the stations page (Sarajevo, against the e2e fake WAQI) and a city without a station (Tuzla); the home capture includes „Zrak danas".

Not captured, because the state does not exist in the product (yet): edit report (no edit screen; the
API supports edits while SUBMITTED), saved reports list, workspace analytics, stale news (no external
feeds, owner decision Q4), a hidden report seen by its author (no hidden seed data), before/after photos
on a resolved report (the seed has no photos), map with a selected marker (selection is not in the URL;
the list/marker sync is covered by the map's own behaviour, not by a capture), the home section without
active initiatives (every seeded city has one; checked by hand, VA-30), an initiative with photos (the
seed has none; the e2e form test uploads one), a recognition with a level mark (nobody in the e2e data
has five resolved reports; the „5+" pill was checked by hand on the dev server).

## Findings

Severity: **high** = looks generic, unfinished or broken, or blocks a task; **medium** = visibly
unpolished or slows a task; **low** = minor. Rubric numbers refer to `docs/DESIGN_SYSTEM.md` §15,
heuristics to Nielsen (H1–H10). Evidence: `docs/visual-audit/<page>@<width>.png` (before left, after right).

| ID | Sev. | Page @ width | Finding | Fix | Status |
|---|---|---|---|---|---|
| VA-01 | high | landing, onboarding @ all | The step illustration rendered as an empty white card with reduced motion: the "flash" overlay was transparent only through its keyframes, and the reduced-motion rule ends animations at once. | Overlay is transparent by default (`StepVisuals.tsx`). | fixed |
| VA-02 | high | admin audit @ all | Raw codes as content (`report.created`, entity `report`), English tab "Audit log", and a filter that required knowing the codes (H2, H6). | Bosnian labels for all 41 actions and 14 entity types from one shared vocabulary (`packages/shared/src/audit.ts`), typed into the i18n keys so a missing label fails the build; the code stays as secondary `<code>`; tab "Zapisnik"; the filter is a labelled list. | fixed |
| VA-03 | high | feed, resolved, city picker, top-bar search, admin users, workspace queue @ all | Search icons invisible: the frosted `.glass` field creates a stacking context that painted over the icon placed before it. | Icons sit above the field (`z-10`). | fixed |
| VA-04 | medium | feed @ 390 | The status filter scrolled inside its pill with the last option cut off. | Compact segmented size and "Sve" instead of "Svi statusi": all four options fit at 390. | fixed |
| VA-05 | medium | report detail @ 390, 768 | Follow, save, share and the support panel came after the whole timeline and comment thread. | Three-block grid: summary, then the action panel, then timeline and comments; the panel stays a sticky aside from 1024. Actions are 44 px tall on touch widths. | fixed |
| VA-06 | medium | feed, home, my reports, report detail @ all | A report without a photo got a full 4:3 placeholder (16:9 hero on the detail page, about 390 px tall at 1440), so photo-less feeds were walls of empty tinted boxes and the detail title sat low. | A short category banner when there is no photo: 5:2 on cards, 5:2 / 3:1 on the detail page. | fixed |
| VA-07 | medium | admin @ 390 | Tabs wrapped onto two lines; the tab list had no arrow-key support (WAI-ARIA tabs). | One row (compact type on phones, scrolls only below 360 px), roving tab stop with arrows / Home / End, tab–panel links. | fixed |
| VA-08 | medium | workspace queue @ 390, 768 | An 860 px table in a scroller: titles cut mid-word, status and assignment off-screen; the four filters stacked as a ragged column. | Compact rows (the overview's) below 1024 px, the table from 1024; filters two per row on phones. | fixed |
| VA-09 | medium | workspace @ 390 | The nav scroller cut off the current tab ("Ponovno otvara…" while on that page). | On phones inactive tabs show their icon only (name kept for screen readers, tooltip on hover); the current tab keeps its label. All four fit. | fixed |
| VA-10 | medium | report wizard @ all | Every step change waited 220 ms on an empty panel (exit fade before the next step); axe also measured text mid-fade. Breaks the "no exit animations that delay navigation" rule. | The old step leaves at once; the new step still eases in. | fixed |
| VA-11 | medium | wizard location @ all | The rounded map card clipped the tile attribution in its corner (attribution must stay visible, ARCHITECTURE G-15). | Attribution inset as a small pill inside rounded map cards. | fixed |
| VA-12 | medium | report wizard @ all | A decorative 3D orb floated on every step (on top of long titles at 390, e.g. "Možda je već prijavljeno") and the restore-draft screen used the 3D pin. DESIGN_SYSTEM §8.2 lists the wizard under "never" for 3D (rubric 5). | Both removed; the restore screen uses the empty-state icon badge. | fixed |
| VA-13 | low | login, register, announcement editor @ all | Checkboxes were 22 × 22 px (WCAG 2.5.8 minimum is 24). | 24 px. | fixed |
| VA-14 | low | institution profile @ all | The "too few reports" note used a hard-coded 5, not the shared `KPI_MIN_N` the API uses to withhold the medians. | Uses `KPI_MIN_N`. | fixed |
| VA-15 | low | city home (offline, nothing cached) @ 390 | Lists stay as skeletons until the connection returns; only the offline banner explains why. | None yet: the service worker caches the app shell only (`docs/PERFORMANCE.md`), so there is no data to show. | open (accepted) |
| VA-16 | — | announcement editor @ all | Date and time fields show the browser's own format (`mm/dd/yyyy` in the English Chrome used here). Chrome uses the device locale on a Bosnian phone; a page cannot set it. | — | limitation |
| VA-17 | — | wizard location @ 390 | The first run measured a 398 px scroll width. A direct probe (phone emulation and plain viewport, dev server) measured 390 px with only clipped decoration and map tiles past the edge. Attributed to the emulated full-page screenshot. | 390 px captures use plain viewports. | not reproduced |
| VA-18 | low | analytics @ all | "Riješeno" (resolved during the period, any creation date) sits next to "Stopa rješavanja · X od Y" (only reports created in the period) with a different count and no definition in "Kako računamo", although the page promises one for every number (H2, H10). | Definition added to the methodology list, saying why the two counts can differ. | fixed |
| VA-19 | medium | city picker @ all | With no city chosen, every city item in the sidebar and the pill nav pointed at the picker, so all of them showed (and announced) as the current page at once. | Such placeholder links are never marked current (`aria-current="false"`, no active style). | fixed |
| VA-20 | medium | 404 for a one-segment URL @ all | `/ne-postoji-ovakva-stranica` matches the city route, so the nav took the bad slug as the city: "Početna" showed as current and every nav link led to another 404. | The current city ignores a URL slug that is not in the city list (once the list is loaded). | fixed |
| VA-21 | low | wizard review @ all | Without an address the location row showed bare coordinates as its value, and the photo row was labelled with the step's imperative title ("Dodaj fotografije"). | "Označeno na mapi" with the coordinates as secondary text; row label "Fotografije". | fixed |
| VA-22 | low | admin users, admin audit @ 390 | The admin tables scroll sideways on phones; the role selector and the action column start off-screen. All controls stay reachable. | None yet (a stacked phone layout for the admin tables). | open (accepted) |
| VA-23 | low | admin audit @ all | Entity IDs were shortened to their first 8 characters, which for UUIDv7 is the timestamp: entries a minute apart showed the same "ID" (seen in the final capture). | The last 8 characters (random part), full ID on hover. | fixed |
| VA-24 | medium | admin audit @ 390, 768 | The table scrolls sideways there but holds no focusable control (pagination disabled on one page), so keyboard users could not scroll it (axe `scrollable-region-focusable`, WCAG 2.1.1; caught by the admin re-capture). | The scroller is a focusable, labelled region with a visible focus ring. | fixed |
| VA-25 | medium | Google nickname step @ 390 | A 34-character e-mail address (no spaces, so no line break) pushed the auth layout to 391 px (caught by the 2026-12-05 guest capture). The demo addresses were just short enough to hide it on the other pages that show an e-mail. | `wrap-anywhere` on every displayed e-mail: Google step, profile, registration and password-reset confirmations, admin users and members. | fixed |
| VA-26 | medium | initiative detail (guest, citizen, organiser, staff) @ 768, 1920 | axe `definition-list` and `dlitem` (serious, WCAG 1.3.1): the goal's term and value sat in an extra flex wrapper next to the icon, so they were not a term–value pair of the list, and the icon tile was a stray child of the `dl` (first Phase 12.1 capture). | Every fact is a `div` holding only its `dt` and `dd`; the decorative icon sits inside the `dt`. | fixed |
| VA-27 | medium | initiatives list (active, past, empty filter) @ 320 | „Prijavi se da pokreneš inicijativu" stayed on one line and pushed the page to 334 px. | The start button wraps its label (at least 48 px tall). | fixed |
| VA-28 | medium | initiative detail (citizen, staff) @ 320 | „Podržavam" and „Učestvujem" sat side by side and could not wrap: 370 px. | The pair wraps; each toggle grows from a 9 rem basis and stays 48 px tall. | fixed |
| VA-29 | medium | initiative detail (staff) @ all | Staff whose institution already endorsed the initiative still got „Službeno podrži" with that institution preselected, a button that changed nothing (rubric 8, H1). Following it up showed that the API let staff of another institution in the city replace someone else's endorsement. | Only the endorsing institution or a Super Admin may change or withdraw an endorsement (policy and service, T-INIT-08). The panel offers only institutions other than the current endorser; otherwise it names the endorser and offers „Povuci službenu podršku" (T-INIT-E2E-05). | fixed |
| VA-30 | medium | city home @ 390 | Found in review, not in a capture (every seeded city has an active initiative): phones had no way to the initiatives when a city had none active, because the pill nav has no room for them and the home section disappeared when its list was empty. | The section always renders once loaded: up to three initiatives, or a short empty state with „Otvori inicijative". Checked by hand on the e2e stack at 390 px with Trebinje's only initiative completed: the home shows the empty state and the button opens the list. | fixed |
| VA-31 | low | initiative detail (organiser, staff) @ 1440, 1920 | Found in review: the side column was sticky for everyone. With the organiser's panel it is about 880 px tall before anyone has signed up (capture at 1440), more than the 812 px left under the header in a 1440 × 900 window, so a sticky column keeps its lower part (participants, share) out of view until the main column ends. | Sticky only while the column is short (guests and citizens); with the organiser's or the staff panel it scrolls with the page. | fixed |
| VA-32 | low | initiative organiser panel, initiative start and edit forms @ all | From the informational list of controls under 24 px: the „Važno" checkbox was a native 20 px box (squeezed to 17 px wide by its label on phones) instead of the shared 24 px checkbox (VA-13), and the back link above the form was 22 px tall without the design system's focus ring. | The shared `Checkbox`; the back link is a tertiary button (36 px), as on the forgot-password page. | fixed |
| VA-33 | low | initiative start form @ all | „Nije obavezno" followed the „Fotografije" label directly, while every other optional field shows it at the right end of its label row (H4). | The same label row as the other fields. | fixed |
| VA-34 | medium | map, map heat states @ 1440, 1920 | Found in the Phase 12.2 review, older than it (the Phase 12.1 capture shows the same): from lg up the map page is a card with 32 px corners, and the radius clipped the end of the tile attribution („Testne pločic…"; with OpenStreetMap tiles the end of „contributors"). The attribution must stay visible (CLAUDE.md rule 5, ARCHITECTURE G-15); VA-11 had fixed only the wizard's map. | The same inset pill as VA-11 from 64 rem up (`map-inset-lg`); on phones the map is full-bleed and the attribution stays flush in the corner. Checked on the dev server at 1440 px: the pill sits 12 px from the right and 10 px from the bottom and shows „Leaflet | © OpenStreetMap contributors" in full. The report detail's mini map was checked as well: its own attribution link is not clipped. | fixed |
| VA-35 | medium | profile with „Sva priznanja i kako se dobijaju" open (citizen) @ 768, 1920 | axe `definition-list` and `dlitem` (serious, WCAG 1.3.1), the same mistake as VA-26: each recognition's term and description sat in an extra wrapper next to the icon, so they were not a term–description pair of the list (first Phase 12.3 capture). `a11y.spec.ts` scans the profile with the disclosure closed, where axe skips its content, so only the capture, which opens it, could see this. | Every recognition is a `div` holding only its `dt` and `dd`; the decorative icon sits inside the `dt`, and the description is indented to the name. | fixed |
| VA-36 | medium | map (both views), analytics „Mjesta s najviše prijava" @ all | Found by the owner (2026-12-11): „Toplotna mapa" is a technical term (heat map) that does not say what the view shows (H2). The switch's other option, „Markeri", named the drawing technique instead of the content as well. | The views are „Svaka prijava" and „Prijave po području"; the URL value is `prikaz=podrucja`, and the old `prikaz=toplotna` still opens the area view, so saved links keep working (T-HEAT-E2E-01). Analytics links „Pogledaj sva područja na mapi". Checked on the dev server at 1440 px. | fixed |
| VA-37 | low | air @ 390 | Phase 14.2 review: in „Šta znače kategorije" the ranges („51–100", „101–150") broke onto two lines in their 4.5 rem column. | The range column is 5.5 rem at every width and the range does not wrap. | fixed |
| VA-38 | low | air-no-station @ all | A city without a station still showed the category legend under „Nema mjerne stanice"; the approved plan says such a city shows that notice and nothing else. | The legend shows only next to readings. | fixed |
| VA-39 | low | home-guest („Zrak danas") @ 390, 768 | The link „Sve stanice i zagađivači" sat 12 px to the right of the card's text: its own padding, with the negative margin only from `lg`. | The negative margin applies at every width, so the link's text lines up with the card's. | fixed |
| VA-40 | low | air @ all | Each station's link said „Stanica na aqicn.org" whatever its address; with the e2e fake it pointed to example.org, so the label could say something untrue. | The label names the link's own host („Stanica na aqicn.org" for WAQI's pages). | fixed |
| VA-41 | low | air @ all | The capture report listed each station's link at 22 px tall. It sits beside the heading, not inside a sentence, so the inline exemption of WCAG 2.5.8 does not cover it. | The link is an inline block with 2 px vertical padding (26 px); the next capture lists nothing under 24 px on the page. | fixed |
| VA-42 | low | board, home-guest, home-citizen, institution @ all | The capture report listed the institution link in announcement cards at 18 px tall („Gradska uprava — Sarajevo", 172 × 18). Like VA-41 it is a line of its own under the title, not part of a sentence; the card's „Prikaži više" button for long texts was as small. | Both are inline flex boxes at least 24 px tall; the card looks the same, because the „Simulacija" badge already made that row 24 px. The re-capture lists neither. | fixed |
| VA-43 | medium | ws-field @ 320 | „Terenski rad" was 376 px wide at 320 px. Below `xl` its grid had no column template, so the implicit `auto` column grew to the longest unbroken line, a truncated invitation address. | `grid-cols-1` (`minmax(0, 1fr)`) below `xl`; the truncation now works inside the card. |
| VA-44 | low | worker-task @ all | The photo counter read „0 od 3 fotografija": after 3 the noun is „fotografije". At 390 it also wrapped to two lines beside its label. | It reads „0 od 3"; the label beside it, „Fotografije završenog posla", names what is counted. |
| VA-45 | low | worker-task @ all | „Otvara Google mape s uputama do mjesta problema." sat under both buttons, after „Javna stranica prijave", so it read as a note on that link. | It sits under „Upute do lokacije", the link it describes (and its `aria-describedby` target). |
| VA-46 | low | ws-field @ 1440, 1920 | In the 26 rem crew column the invitation form kept the address field and „Pošalji poziv" side by side, which left the field about 160 px wide. | The two stack from `xl`, where the card sits in that column; between `sm` and `xl` the card spans the page and they stay side by side. |
| VA-47 | medium | ws-report-sheet, ws-field-sheet, ws-field-new-task @ 320 | With the fifth tab („Teren") the sheet's tab row needs about 322 px. Measured with a one-off script (the 320 pass visits plain URLs, and the sheet opens in a flow): the tabs were 41 px wider than the row at 320 and 1 px wider at 360. | The row wraps when it does not fit (four tabs, then „Teren" on its own line) and each tab grows to fill its line. Measured again: no overflow at 320, 360 or 390; at 390 the five tabs stay on one line. |
| VA-48 | low | invitation-guest @ 390 | The page was 400 px wide: the bold line „Prijavi se nalogom s adresom …" holds the invited address, which does not break. | Both lines that hold the address wrap anywhere when needed (`wrap-anywhere`, as on registration). |

## Evidence

Before/after pairs in `docs/visual-audit/` (made with `node scripts/visual-contact-sheet.mjs after --compare before …`):
`landing@390` (VA-01) · `admin-audit@390`, `admin-audit@1440` (VA-02, VA-07, VA-23) · `feed@390` (VA-03, VA-04,
VA-06) · `detail-in-progress@390`, `detail-in-progress@1440` (VA-05, VA-06) · `ws-queue@390` (VA-03, VA-08,
VA-09) · `ws-reopen@390` (VA-09) · `wizard-3-location@390` (VA-11, VA-12) · `wizard-5-similar@390` (VA-10,
VA-12) · `wizard-6-review@390` (VA-10, VA-21) · `city-picker@1440` (VA-19) · `not-found@1440` (VA-20).
The "before" side of the 390 pairs comes from the phone-emulated first run, so some show the sticky header
or skip link mid-page; those are the capture artifacts described under Method, not defects.

## Rubric pass (final captures)

Visual review of every captured page at the four widths; "pass" means no "yes" left on that point.

| # | Point (DESIGN_SYSTEM §15) | Result |
|---|---|---|
| 1 | shadcn defaults, missing v2 signatures | Pass. Capsule buttons with a lip, white cards on the canvas and bold type throughout. The stock `components/ui/tabs.tsx` is unused. |
| 2 | Identical card grids, cards in cards | Pass. Photo cards only for reports (feeds, my reports); institutions, notifications, news and the staff queue are lists or a table. |
| 3 | Off-palette gradients, stock illustrations | Pass by visual check (not a code audit): CTA, brand and highlight gradients only; the onboarding illustrations are drawn in code (their "Ilustracija" tag was removed on 2026-12-05 at the owner's request, DESIGN_SYSTEM §8.1). |
| 4 | Glass outside floating chrome | Pass. Glass on the pill nav, sidebar, top bars, sticky footers, filter capsules and search fields; no glass content cards. |
| 5 | Decoration on task screens | Pass. No 3D anywhere since ADR 022 (2026-12-06; VA-12 had already taken it out of the wizard); the soft aurora is the shell canvas, the vivid one stays on onboarding and auth (§8.2). Re-checked on the 2026-12-06 capture (guest, citizen). |
| 6 | Emoji icons, mixed strokes, unlabeled icon buttons | Pass. Lucide icons only; icon-only controls are named (axe clean), the phone workspace tabs also have tooltips. |
| 7 | English, Title Case, inconsistent terms | Pass after VA-02 and VA-21. |
| 8 | Fabricated numbers, dead buttons, fake interaction | Pass. Numbers come from the e2e database; demo content is labelled (banner, "Simulacija", demo news note; demo initiatives carry „Demo" and their simulated endorsements „Simulacija"); analytics shows its denominators and withholds medians below 5 (VA-18 adds the missing definition). The one dead button found in Phase 12.1 (VA-29) is gone. |
| 9 | Weak hierarchy | Pass. One primary action per region; KPI tiles lead with one number; page purpose is stated in each lead. |
| 10 | Contrast, small text, long lines | Pass. axe clean at 768 and 1920 (`a11y.spec.ts` covers 1440 and Pixel 7); reading pages cap line length. |
| 11 | Rainbow overload | Pass. Status pills and category tints coexist on cards; filtered feeds get colourful but stay legible. The heat map uses a single hue, light to dark. |
| 12 | Desktop emptiness at 1440/1920 | Pass. Content containers cap width; news, activity, legal pages and settings are centred reading columns and the wizard a centred focus column, by design. |
| 13 | Layout shift, spinners, missing states | Pass with VA-15 open (offline lists without cache stay skeletons). Empty and error states captured: empty feed, no notifications, empty moderation queue, empty initiative filter, a profile without recognitions (staff account), 403, 404. |
| 14 | Default Leaflet markers, missing attribution | Pass after VA-11 and VA-34. Brand pins and clusters; the heat map's cells are one purple hue with an outline and a numeric legend (DESIGN_SYSTEM §2.4); attribution visible on every map, including the map page's rounded corner since VA-34. |
| 15 | Overflow, touch targets, covered focus | Pass. No overflow at 320 or 390, key targets ≥ 44 px, and the 24-step focus walk on the key pages (city home, feed, report detail, login) never lands under a sticky bar. |
| 16 | Motion that delays or ignores reduced motion | Pass after VA-01 and VA-10. |

Heuristics (Nielsen) that produced findings: H1 visibility of system status (VA-19, VA-20, VA-29), H2 match with the real world (VA-02, VA-21), H4 consistency (VA-09, VA-19, VA-33), H6 recognition rather than recall (VA-02), H8 minimalist design (VA-06), H10 help and documentation (VA-18).

## Automated results

| Run | Screenshots | Checked states | Defects | Notes |
|---|---|---|---|---|
| before (2026-12-01) | 202 | 168 | 31 | Fewer checked states because some flows stopped early (e.g. the wizard's duplicate-report rejection at 768+, fixed in the spec by a different report per width). 4 real (VA-02 raw codes); 1 emulation artifact (VA-17); 24 console lines for the expected 404 of the not-found page and 2 focus-check false positives, both harness noise: the spec now tracks 4xx responses instead of the console line and waits two frames before measuring focus. |
| intermediate (first fixes) | 205 | 204 | 8 | 4 × VA-02 (secondary code line, now `<code>` and skipped by the text scan), 4 × axe contrast on wizard steps 5–6 measured mid-fade (VA-10). |
| final (all fixes, 2026-12-01) | 205 | 204 | 0 | 21 of 21 capture tests passed (6.3 min). The 320 px pass found no overflow. After VA-23 the admin pages were re-captured (with citizen 390/768 first, so the audit log has rows): axe caught VA-24; after its fix 6 of 6 passed with 0 defects. |
| 3D removal and new logo (2026-12-06) | 136 | 136 | 0 | Subset after ADR 022: guest at all four widths and citizen at 390 and 1440, 6 of 6 tests passed (5.0 min). The reports list only inline text links under 24 px tall (institution names, „Sarajevo", „Zaboravljena lozinka?"), which WCAG 2.5.8 exempts as inline targets; none of them changed. The other roles were not re-captured. |
| Phase 12.1, first run (2026-12-06) | 245 | 249 | 21 | 12 of 21 tests passed. Every defect was on the new initiative pages: 16 axe results (`definition-list` and `dlitem` on the detail at 768 and 1920 for all four viewers, VA-26) and 5 overflows at 320 (VA-27, VA-28). |
| Phase 12.1, after the fixes (2026-12-06) | 245 | 244 | 0 | Full matrix, 21 of 21 tests passed (7.5 min), 61 page states. Under 24 px the report lists the same inline links as the previous row, the breadcrumb „Sarajevo" on the detail pages (as on report detail), and the „Važno" checkbox and the form's back link, which led to VA-32. |
| Phase 12.1, citizen re-captures (2026-12-06) | 64, 64 | 64, 64 | 0, 0 | After VA-32 and again after VA-33: the citizen role at all four widths, 4 of 4 tests passed both times (2.0 and 2.1 min). The checkbox and the back link left the under-24 px list. Only the citizen sees those pages, so the other roles were not re-captured. |
| Phase 12.2 (2026-12-06) | 257 | 256 | 0 | Full matrix, 21 of 21 tests passed (7.4 min, inside one run of the whole suite), 64 page states (new: map-heat, map-heat-table, map-heat-selected; the analytics capture now includes „Mjesta s najviše prijava"). Under 24 px the report lists the same inline links as after Phase 12.1, none on the heat map or the analytics card. VA-34 came from reviewing these screenshots, not from a check. |
| Phase 12.2, guest re-capture after VA-34 (2026-12-06) | 70 | 70 | 0 | Guest at 1440 and 1920, the widths where the map page is a rounded card: 2 of 2 passed (2.5 min, together with the map specs). The attribution shows in full as an inset pill. The other roles do not open the map in the capture, so they were not re-captured. |
| Phase 12.3, first run (2026-12-06) | 104 | 104 | 4 | Citizen and staff at all four widths, the roles whose pages changed (new: profile-recognitions-all, public-profile, profile-staff; the citizen's profile now shows „Priznanja"): 6 of 8 tests passed (4.2 min). All 4 defects were axe `definition-list` and `dlitem` on the open list of all recognitions at 768 and 1920 (VA-35). |
| Phase 12.3, citizen re-capture after VA-35 (2026-12-06) | 72 | 72 | 0 | Citizen at all four widths: 4 of 4 passed (2.7 min). Under 24 px the report lists the same inline links as after Phase 12.1, plus the city link on the public profile (82 × 22; older than this phase, captured for the first time). Nothing else interactive lies within its 24 px circle, so it meets WCAG 2.5.8 through the spacing exception. The 390 screenshots of the open list show the sticky bar and the skip link mid-page because the click scrolled the page (the capture artifact described under Method). |
| Bundle pass (2026-12-06) | 269 | 268 | 0 | Full matrix, 21 of 21 tests passed (9.8 min, inside one run of the whole suite). What the pass changed on screen: the analytics status donut is SVG now and starts at 12 o'clock, running clockwise (reviewed at 390, 1440 and 1920: same ring, gaps, rounded corners and legend); the vote control animates with CSS (the captures show it at rest). Under 24 px the report lists the same links as after Phase 12.3. |
| Phase 12.3, full matrix (2026-12-06) | 269 | 268 | 0 | All roles: 21 of 21 tests passed (9.4 min, inside one run of the whole suite), 67 page states (new: profile-recognitions-all, public-profile, profile-staff). Under 24 px the report lists the same inline links as the citizen re-capture; the institution profile's „Sarajevo" link has the same 82 × 22 size as the public profile's. |
| Phase 14.2, first run (2026-12-11) | 16 | 16 | 0 | Guest at all four widths, limited with the new `VISUAL_PAGES` filter to the pages this phase changed: the stations page (`air`, against the e2e fake WAQI), a city without a station (`air-no-station`), the city home with „Zrak danas" and data sources. 4 of 4 tests passed (1.4 min). Looking at them gave VA-37 to VA-40; under 24 px the report listed the station link (VA-41) and the home's inline links, which were there before. |
| Phase 14.2, re-capture after VA-37..40 (2026-12-11) | 12 | 12 | 0 | `air`, `air-no-station` and `home-guest` at all four widths: 4 of 4 passed (1.2 min). The ranges stay on one line, the city without a station shows only the notice, the card's link lines up, the station link names its host. |
| Phase 14.2, after VA-41 (2026-12-11) | 4 | 4 | 0 | `air` at all four widths: 4 of 4 passed (50 s), nothing under 24 px on the page. The other roles see the same pages, so they were not captured; the full matrix runs at the end of Phase 14. |
| Phase 14.3, first run (2026-12-11) | 32 | 32 | 0 | Guest and citizen at all four widths, limited to the pages this phase changed and pages that show the new logo: the board (`board`, with the focus check), its news tab (`board-news`), filters with no match (`board-empty`), the city home with „Obavještenja na snazi" (guest and citizen), an institution profile, data sources and the landing page. 8 of 8 tests passed (2.1 min); the filter skips the offline shell. Looking at them: the groups in order with the soonest upcoming first, the archive closed, the empty state with „Poništi filtere", the traced logo in the sidebar, the top bar and the footer. Under 24 px the report listed the institution link in announcement cards (VA-42), and the home's „Pogledaj kratki vodič" and the profile's „Sarajevo" breadcrumb, which were there before. |
| Phase 14.3, after VA-42 (2026-12-11) | 12 | 12 | 0 | `board`, `home-guest` and `institution` at all four widths: 4 of 4 passed (1.2 min). Under 24 px only „Pogledaj kratki vodič" and the „Sarajevo" breadcrumb remain. The full matrix runs at the end of Phase 14. |
| Phase 14.4, first run (2026-12-11) | 48 | 49 | 6 | Guest, staff, admin and worker at all four widths, limited to the pages this phase added or changed: the invitation page (an invalid link, and a real invitation seen by a guest), the privacy notice, the workspace overview (new navigation entry), the report sheet, „Terenski rad" (also with a sheet open on „Teren" and with the new-task form), the admin users and institutions pages, and the worker's „Moji zadaci" and task page. 11 of 16 tests passed (2.7 min). Defects: 4 × the invalid link's expected 400 from the invitation preview (a gap in the spec, which now lists it as expected, like the not-found page's 404), VA-48 and VA-43. Looking at the screenshots gave VA-44 to VA-47. Nothing under 24 px on these pages. |
| Phase 14.4, re-capture (2026-12-12) | 16 | 16 | 0 | `invitation-invalid`, `invitation-guest`, `ws-field` and `worker-task` at all four widths after VA-43, VA-44, VA-45 and VA-48: 12 of 12 capture tests passed (1.7 min, in one run with the field-work e2e test, which passed). |
| Phase 14.4, after VA-46 and VA-47 (2026-12-12) | 16 | 16 | 0 | `ws-report-sheet`, `ws-field`, `ws-field-sheet` and `ws-field-new-task` at all four widths: 4 of 4 passed (1.3 min). The invitation form stacks in the crew column at 1440 and 1920; the five tabs stay on one line at 390 and wider. The full matrix runs at the end of Phase 14. |

## Limitations

Rendered in desktop Chrome on Windows only. Not verified: real iOS Safari (safe areas, the sticky
wizard footer above the keyboard, backdrop-filter quality), Android Chrome on a real device, high-DPR
rendering (captures use a device scale factor of 1), Apple's SF Pro rendering (Windows renders Inter),
screen readers (see `docs/ACCESSIBILITY.md` §3), dark mode (not designed; the app is light only).

The 320 px pass visits plain URLs only, so sheets, dialogs and other states reached through a flow are not
checked at 320 by the spec. VA-47 was seen at 390 (a full tab row) and measured at 320 and 360 with a one-off script.

Capture artifact still present: a few full-page captures (e.g. report detail at 390) paint the sticky
header and the skip link mid-page. A direct probe of that page at 390 px measured scroll 0, focus on
`main` and the skip link hidden, so it comes from the capture sequence, not from the app.
