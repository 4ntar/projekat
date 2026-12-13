# MojGrad.ba — Design System

Status: **v2 "Fairy"** (2026-11-30). This document defines the visual identity, tokens, components, patterns and the audit rubric that keeps the product from looking generic. Implementation: Tailwind CSS v4 `@theme` tokens in `apps/web/src/styles/index.css` + shadcn/ui source (Radix primitives), restyled. Nothing ships in shadcn's default look. Tokens, primitives, the app shell, the background effects and the onboarding are implemented; the other components and page blueprints describe the target design.

**Revision history**

| Version | Date | Change |
|---|---|---|
| v2.3 | 2026-12-11 | At the owner's request: the mark is the owner's own drawing, traced exactly from their file onto the same tile, gradient and sheen; the home is a true cut-out (`ARCHITECTURE.md` ADR 025, amended). |
| v2.2 | 2026-12-11 | At the owner's request:<br>• the logo mark becomes a tree whose crown holds a home, with a trunk that becomes a path, in the same tile and gradient (`ARCHITECTURE.md` ADR 025);<br>• the map's „Toplotna mapa" is renamed „Prijave po području", with „Svaka prijava" for the markers. |
| v2.1 | 2026-12-06 | At the owner's request: every CSS 3D shape is removed (the extruded pin, orbs, ring and glass cube; "remove all the 3D, everything that spins"), the aurora stays; the logo mark becomes a swoosh that opens into a leaf, with a sparkle ("swoosh, cleaning, eco"). A mascot was tried the same day and dropped at the owner's request. Decision record: `ARCHITECTURE.md` ADR 022. |
| v2 "Fairy" | 2026-11-30 | Replaces v1 "Most green" at the owner's request: the "Fairy" palette with accessible tonal scales, system SF / Inter type a notch bolder, generous radii and capsule controls, a floating glass pill navigation, an animated aurora and CSS-only 3D accents, a guest onboarding. Voice, glossary, city grammar, categories and accessibility rules carry over. Decision record: `ARCHITECTURE.md` §15, ADR 019. |
| v1 "Most green" | 2026-11-29 | Forest green, moss neutrals and Tenelija sand; Manrope + Inter; moderate radii; full-width bottom nav with an arched „Prijavi" notch. Superseded. |

**Direction.** Apple-like clarity (system typography, a soft grey-blue canvas with white rounded cards, big bold numbers, frosted glass on navigation only) with Duolingo-like warmth (chunky capsule buttons with a pressable lip, bright accents, a friendly step-by-step first run). The owner's references were a Dribbble app UI ("SubPilot": white cards on a grey-blue canvas, large bold numbers, a floating pill tab bar with a dark active item, donut and line charts, circular percentage rings) and Duolingo's screens. We borrow their principles, not their layouts. The owner's brief supersedes the visual guidance of spec §21 (spec colours, "moderate radii", "avoid glassmorphism and gradients"); the guardrails in §8.2 and §15 keep its intent: decoration stays purposeful, sparing and accessible.

---

## 1. Brand

### 1.1 Concept: "Most" (the bridge)

MojGrad.ba is a **bridge between residents and the people who look after the city**. Bridges are among the few symbols shared across all of Bosnia and Herzegovina: Stari most in Mostar, Arslanagića most in Trebinje, Latinska ćuprija in Sarajevo, the Una crossings in Bihać. They stand for connection and patient craft, and they belong to no single group.

The identity uses this idea sparingly and functionally:

| Where | How |
|---|---|
| Logo mark | Since 2026-12-11 (ADR 025), a tree whose crown holds a home and whose trunk becomes a path: a greener neighbourhood to live in, which is what the bridge is for (§1.5). Earlier marks: a swoosh opening into a leaf, with a sparkle (ADR 022, 2026-12-06), and before that a map pin with a bridge-arch window. |
| Success moment | After submitting a report, a green check badge springs in and confetti bursts around it: „Prijava je poslana!". Under reduced motion there is no confetti and no spring. |
| Warm surfaces | **Cream** (`#FFFEF2`, the palette board's fourth swatch) warms positive-impact cards, official responses and demo notices, the role Tenelija sand had in v1 |
| Empty media | A faint topographic contour motif (BiH's valleys and hills) fills slots where a report has no photo. It is used only here and on the 404 and 403 pages. |

Personality: **trustworthy, warm, local, competent and friendly**, with moments of play (onboarding, success, empty states) that never slow a task down. It is not a complaints board, a government form or a toy.

### 1.2 Voice and tone (Bosnian UI)

| Principle | Do | Don't |
|---|---|---|
| Constructive | „Hvala što brineš o svom gradu." | „Prijavite nepravilnosti vlasti." |
| Clear, short | „Dodaj fotografiju" | „Molimo Vas da priložite fotografski dokaz" |
| Honest | „Podaci su simulirani za demonstraciju." | Pretending demo data is real |
| Blame-free errors | „Veza je prekinuta. Pokušaj ponovo." | „Greška 500" |
| Encouraging empty states | „Nema aktivnih prijava ovdje. Odlično!" | „Nema podataka." |

- Address the user informally (**ti**), consistent with the slogans. Institutions write official responses in their own voice.
- **Sentence case** everywhere ("Prijavi problem", not "Prijavi Problem"). Title Case is not Bosnian usage.
- Gender-neutral constructions where possible ("Hvala na prijavi", "Anonimno", not "Anonimni građanin").
- Numbers, dates and relative times always come from `Intl` with `bs-BA` (`1.234`, `29. 11. 2026.`, „prije 3 sata").
- Plurals go through i18next plural keys backed by `Intl.PluralRules("bs")`: `1 glas · 2 glasa · 5 glasova`, `1 prijava · 3 prijave · 11 prijava`, `1 komentar · 2 komentara · 7 komentara`, `1 dan · 4 dana · 12 dana`.

### 1.3 Glossary (resolves the "prijava" ambiguity, ARCHITECTURE G-12)

| Concept | UI term | Avoid |
|---|---|---|
| Report a problem (verb / CTA) | „Prijavi problem" (also the accessible name of the gradient „+" in the pill nav) | — |
| A report (noun) | „prijava" (context makes it a problem report) | „tiket", „slučaj" |
| Sign in / sign up / sign out | „Prijavi se" / „Registruj se" / „Odjavi se" | „Prijava" as a heading for login |
| Account | „Nalog" | „Profil" for settings (Profil is the public face) |
| Upvote / downvote | „Podržavam" / „Nije prioritet" | „Like / dislike", „Lažno" |
| Follow / save | „Prati" / „Sačuvaj" | — |
| Official response | „Službeni odgovor" | — |
| Staff workspace | „Radni prostor" | „Admin panel" (that is the Super Admin's area) |
| Simulated institution | badge „Simulacija" | — |
| Citizen initiative: support / take part | „Inicijativa", „Podržavam" / „Učestvujem" | „Prijavi učešće" („Prijavi" is taken by reports and signing in), „peticija" |
| Initiative endorsed by an institution | „Službeno podržava: …" or „Nije službeno odobreno" | „Odobreno" without the institution's name |
| In-app notification / its page | „obavijest" / „Aktivnosti" | „notifikacija" |
| Official announcement (the board) | „obavještenje" | „obavijest" for an announcement |
| Web Push on a device (Phase 14.6) | „Obavještenja na telefonu" (the settings section), „uređaj" | „push", „notifikacije" |

### 1.4 City names in sentences

Copy templates use grammatical forms stored per city (`cities.localized_names`), never string concatenation.

| City | Gender | Hero („Zajedno za ljepš- …") | Locative („u …") | Genitive („iz …") |
|---|---|---|---|---|
| Sarajevo | n | za ljepše Sarajevo | u Sarajevu | iz Sarajeva |
| Tuzla | f | za ljepšu Tuzlu | u Tuzli | iz Tuzle |
| Banja Luka | f | za ljepšu Banju Luku | u Banjoj Luci | iz Banje Luke |
| Mostar | m | za ljepši Mostar | u Mostaru | iz Mostara |
| Zenica | f | za ljepšu Zenicu | u Zenici | iz Zenice |
| Bihać | m | za ljepši Bihać | u Bihaću | iz Bihaća |
| Bijeljina | f | za ljepšu Bijeljinu | u Bijeljini | iz Bijeljine |
| Brčko | n (adjectival) | za ljepše Brčko | u Brčkom | iz Brčkog |
| Prijedor | m | za ljepši Prijedor | u Prijedoru | iz Prijedora |
| Doboj | m | za ljepši Doboj | u Doboju | iz Doboja |
| Trebinje | n | za ljepše Trebinje | u Trebinju | iz Trebinja |

Templates pick the stored form: the home headline `home.title` takes the locative („Šta se dešava u Tuzli"); the slogan headline `hero.title_m|f|n` takes the accusative with the gender-matched adjective (`ljepši/ljepšu/ljepše`). Each template gets a unit test per gender.

### 1.5 Logo

- **Mark (app-icon tile):** since 2026-12-11 (ADR 025), the owner's own drawing: a white tree whose round crown holds a home, cut out so the tile shows through it, with a white window, and a trunk that bends down to a straight ground line. It is traced from the owner's file (`apps/web/brand/mark-source.webp`) into one path that stays within 0.45 px of the drawing at 1024 px. The mark is centred, 24 of the tile's 32 units tall. It sits on a rounded square with a soft top sheen:
  - corner radius 9/32, about 28%;
  - filled with the brand gradient Brand 500 → Iris 500 → Aqua 400 on the diagonal, in user space.

  The inverse variant, for dark or coloured surfaces, is a white tile with the mark in the gradient. The path lives in `components/brand/mark-path.ts`, written by `apps/web/scripts/trace-mark.mjs`; `Logo.tsx` and `apps/web/scripts/generate-icons.mjs` both read it. Before 2026-12-11 the mark was a swoosh opening into a leaf, with a sparkle (ADR 022); earlier on 2026-12-11 it was our own redraw of the owner's reference picture.
- **Wordmark:** `mojgrad` in the UI face (§3) at weight 800, tracking −0.035em, Ink 900. `.ba` in Brand 600 (5.27:1 on white). Inverse: white with a Brand 200 `.ba`.
- **App icon / favicon / e-mail:** the tile itself. E-mails carry it as an inline image (96 px, shown at 48). The maskable PWA variant keeps the mark inside the safe zone. For a new drawing from the owner, replace `apps/web/brand/mark-source.webp`, then run `node apps/web/scripts/trace-mark.mjs` and `node apps/web/scripts/generate-icons.mjs` (the tracer refuses an outline more than 0.6 px off).
- Clear space ≥ ¼ of the tile size on every side. Minimum size 16 px; 32–36 px in the app chrome. The SVG is `aria-hidden`; the surrounding link or logo carries „MojGrad.ba" as screen-reader text.

---

## 2. Colour

### 2.1 Primitive palette

The owner's "Fairy" board supplies the anchors: purple `#A163F7`, periwinkle `#6F88FC`, aqua `#45E3FF` and a fourth swatch labelled `#FF7582` (coral) but displayed as cream. Both readings are used: coral is the warm accent, cream (`#FFFEF2`) the warm surface. Each anchor sits inside a derived, contrast-checked ramp (anchors in bold). Ink neutrals are tinted toward the board's navy backdrop (`#2B3A52`). The stock Tailwind palette is reset (`--color-*: initial`), so only these ramps (plus white, black, transparent and `currentColor`) exist as utilities.

| Ramp | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Brand** (purple) | #F8F5FF | #EFE9FE | #E0D2FF | #CBB1FF | #B589FE | **#A163F7** | #8848DA | #6F33B7 | #552190 | #3D136B | #230543 |
| **Iris** (periwinkle) | #F4F7FE | #E7ECFE | #CED9FF | #ABBEFE | **#6F88FC** | #6881F4 | #5166D7 | #3F50B4 | #2D3A8E | #1E2769 | #0E1442 |
| **Aqua** | #EBFAFD | #D5F3FA | #A8E7F4 | **#45E3FF** | #01B9D2 | #0B9DB3 | #048194 | #056877 | #014E5A | #013740 | — |
| **Coral** | #FFF4F4 | #FEE6E7 | #FFCCCD | #FEA4A9 | **#FF7582** | #DF5868 | #C13D4F | #A1293C | #7D182B | #5C0C1C | — |
| **Cream** | #FFFFFA | **#FFFEF2** | #FBF6DC | #F2E9BD | — | — | — | — | — | — | — |
| **Ink** (neutral) | #F8FAFD | #F1F4F8 | #E2E6ED | #CFD5DE | #A3ABB8 | #778190 | #596475 | #424E60 | #2A3648 | #182232 | #080F1C |

Canvas (app background): `#F3F4F9`. Surface: `#FFFFFF`.

Functional hues outside the board, kept for meaning:

| Ramp | Steps | Role |
|---|---|---|
| Green | 50 #EDF9F1 · 100 #E6F6EC · 400 #4CC77F · 500 #1F9D55 · 600 #187A43 · 700 #14663A · 800 #0E4A2A | Success, RESOLVED, public spaces |
| Amber | 50 #FFF8E6 · 100 #FFF4D6 · 300 #FFD36B · 400 #FFC23D · 500 #E39B00 · 700 #8A5300 | Warning, IN_PROGRESS, lighting, warm badges |
| Orange | 50 #FFF0E6 · 500 #F26B2A · 700 #A8461A | REOPENED |
| Olive | 50 #F1F5E3 · 500 #8AA63A · 700 #5A6B1F | Waste |

Roles of the board ramps:

| Ramp | Role |
|---|---|
| Brand | Primary actions, links, selection, focus, the CTA gradient, VERIFIED, the accessibility category |
| Iris | Gradient partner, info, UNDER_REVIEW, the roads category |
| Aqua | Decorative highlight (aurora, logo tile, illustrations), PLANNED, the water category |
| Coral | Warm accent, danger and REJECTED, the environment category |
| Cream | Warm surfaces (§1.1) |
| Ink | Text, borders, neutral fills, the dark active item in navigation, tooltips, the offline bar |

**Bright = decorative.** The four bright originals never carry text and never sit behind text. On white they measure `#A163F7` 3.72:1, `#6F88FC` 3.18:1, `#45E3FF` 1.53:1 and `#FF7582` 2.59:1. They appear only in decorative layers: the aurora, the logo tile, confetti, illustration accents and chart marks that carry a direct label. Text-bearing fills use the 600+ steps:

| Use | Allowed steps |
|---|---|
| White text on a fill | Brand 600+, Iris 600+, Aqua 600+, Coral 600+, Green 600+, Ink 600+, `--gradient-cta` |
| Coloured text on white or canvas | Brand, Iris and Coral 600+; Aqua, Green, Amber, Orange and Olive 700; Ink 600+ |
| Icons, dividers and decorative marks only | Ink 500 and lighter, the bright originals |

Verified pairs (WCAG 2.x formula, computed from the token values on 2026-11-30):

| Pair | Ratio | Where |
|---|---|---|
| White on Brand 600 `#8848DA` | 5.27:1 | Primary fills, start of `--gradient-cta` |
| White on Iris 600 `#5166D7` | 4.96:1 | End of `--gradient-cta` |
| Brand 700 on Brand 100 | 6.27:1 | Brand badge, VERIFIED pill, accessibility tile |
| Ink 900 on white / canvas | 15.99 / 14.55:1 | Primary text |
| Ink 700 on white / canvas | 8.43 / 7.68:1 | Body copy on cards and on the canvas |
| Ink 600 `#596475` on white / canvas | 5.99 / 5.46:1 | Secondary text (`muted-foreground`) |
| Ink 500 `#778190` on white | 3.94:1 | Icons, decorative marks, input placeholders (never the only label) |
| Input border `#858E9D` on white / canvas | 3.31 / 3.01:1 | Control boundaries (WCAG 1.4.11) |
| White on Coral 600 `#C13D4F` | 5.19:1 | Danger buttons, count badges |
| White on Green 600 `#187A43` | 5.38:1 | Success fills that carry text |
| Green 700 `#14663A` on Green 100 | 6.27:1 | RESOLVED pill, success badge |
| Brand 500 (`--ring`) on white / canvas | 3.72 / 3.39:1 | Focus outline |

An automated test that recomputes every pair from `index.css` was planned in v1 and does not exist yet.

### 2.2 Semantic tokens

Semantic tokens use shadcn-compatible names (`:root` variables exposed through `@theme inline`), so generated components inherit the identity.

| Token (utility) | Value | Use |
|---|---|---|
| `--background` (`bg-background`) | Canvas `#F3F4F9` | App background (soft grey-blue) |
| `--foreground` | Ink 900 `#182232` | Primary text |
| `--card`, `--popover`, `--surface` | `#FFFFFF` | Cards, sheets, popovers, inputs |
| `--muted`, `--secondary`, `--surface-muted` | Ink 100 `#F1F4F8` | Secondary panels, neutral chips, table headers |
| `--muted-foreground` | Ink 600 `#596475` | Secondary text |
| `--surface-warm` | Cream 100 `#FFFEF2` | Positive impact, official responses (§1.1) |
| `--surface-inverse` | Ink 900 | Inverse surfaces |
| `--primary` / `--primary-hover` / `--primary-active` | Brand 600 / 700 / 800 | Primary fills, links, selected states |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--accent` / `--accent-foreground` | Brand 50 / Brand 800 | Subtle highlights, selected rows |
| `--destructive` (`--color-danger`) | Coral 600 `#C13D4F` | Destructive actions (white text 5.19:1) |
| `--border`, `--border-subtle` | Ink 200 `#E2E6ED` | Decorative hairlines and dividers |
| `--input`, `--border-strong` | `#858E9D` | Input and control borders (3.31:1) |
| `--ring` | Brand 500 | Focus outline (§13) |
| `--overlay` | `rgb(8 15 28 / .42)` | Dialog and sheet scrim |
| `--sidebar*` | White 72% glass, Brand 600 primary, Brand 50 accent | Desktop floating sidebar |
| Feedback `success` · `warning` · `info` · `danger` | solid / `-fg` text / `-tint`: Green 500 / 700 / 100 · Amber 500 / 700 / 100 · Iris 500 / 700 / 100 · Coral 600 / 700 / 100 | Notices, toasts, deltas. Every `-fg` passes ≥ 5.7:1 on its tint. |
| `--gradient-cta` | Brand 600 → Iris 600, 135° | Primary buttons, the nav „+", CTA cards, `.text-gradient`. White text passes at both ends. |
| `--gradient-brand` | Brand 500 → Iris 400 → Aqua 300, 135° | Decorative only, never behind text |
| `--gradient-sunset` | Coral 400 → Brand 500, 135° | Decorative only, never behind text |

### 2.3 Status palette (status is never colour alone)

Every status has an **icon, a label and a colour**. Markers also differ by badge shape. Text tokens pass ≥ 4.5:1 on white and on their tint. Solid fills are for markers, dots and timeline nodes, never for text; a glyph on a solid must reach ≥ 3:1 (WCAG 1.4.11). IN_PROGRESS and DUPLICATE solids are too light for white glyphs, so their glyphs are Ink 900.

| Status | Label (bs) | Lucide icon | Solid (marker) | Text | Tint | Text on tint | Glyph on solid | Marker badge |
|---|---|---|---|---|---|---|---|---|
| SUBMITTED | Zaprimljeno | `inbox` | Ink 500 #778190 | Ink 700 #424E60 | Ink 100 #F1F4F8 | 7.64 | white 3.94 | none |
| UNDER_REVIEW | U razmatranju | `scan-search` | Iris 500 #6881F4 | Iris 700 #3F50B4 | Iris 100 #E7ECFE | 5.91 | white 3.48 | small ring |
| VERIFIED | Potvrđeno | `badge-check` | Brand 500 #A163F7 | Brand 700 #6F33B7 | Brand 100 #EFE9FE | 6.27 | white 3.72 | check-dot |
| PLANNED | Planirano | `calendar-clock` | Aqua 500 #0B9DB3 | Aqua 700 #056877 | Aqua 100 #D5F3FA | 5.54 | white 3.24 | clock tick |
| IN_PROGRESS | Radovi u toku | `construction` | Amber 500 #E39B00 | Amber 700 #8A5300 | Amber 100 #FFF4D6 | 5.78 | Ink 900 6.82 (white only 2.35) | half-filled ring |
| RESOLVED | Riješeno | `circle-check` | Green 500 #1F9D55 | Green 700 #14663A | Green 100 #E6F6EC | 6.27 | white 3.49 | check badge |
| REJECTED | Odbijeno | `circle-x` | Coral 500 #DF5868 | Coral 700 #A1293C | Coral 100 #FEE6E7 | 6.10 | white 3.66 | slash |
| DUPLICATE | Duplikat | `copy` | Ink 400 #A3ABB8 | Ink 600 #596475 | Ink 100 #F1F4F8 | 5.43 | Ink 900 6.91 (white only 2.31) | link glyph |
| REOPENED | Ponovo otvoreno | `rotate-ccw` | Orange 500 #F26B2A | Orange 700 #A8461A | Orange 50 #FFF0E6 | 5.30 | white 3.04 | return arrow |

Status hues come from the palette plus the functional green, amber and orange, so they sit with the brand. Markers and other HTML rendered outside React read hex copies of these values (`lib/status.ts`), which must mirror the tokens.

### 2.4 Data visualisation palette

- **Categorical** (up to 8 series, `--chart-1` … `--chart-8`): Brand 500, Iris 400, Aqua 500, Coral 400, Amber 500, Green 500, Brand 800, Ink 400. Every chart also uses direct labels or patterns, so colour is never the only key. Lines, points and thin strokes use the series that reach ≥ 3:1 on white (chart-1, 2, 3, 6 and 7: 3.18–10.47:1). Chart-4, 5 and 8 (2.31–2.59:1) only fill bars, areas or donut segments that carry a direct label.
- **Sequential** (heat map, Phase 12.2): one hue in five steps, Brand 200, 400, 600, 800 and 950, filled at 0.7 opacity so streets stay readable under the cells. Over white that gives OKLab lightness 0.92, 0.80, 0.68, 0.57 and 0.47, with adjacent steps 11.2–14.1 apart (OKLab ΔE × 100, computed from the tokens). The lightest step is only 1.27:1 on white, so every cell has a 1 px Brand 700 outline (7.41:1), which carries the 3:1 non-text contrast (WCAG 1.4.11). Fewer than five legend classes take evenly spread steps (one class: Brand 600; two: 200 and 950; three: 200, 600, 950; four: 200, 400, 800, 950). The legend always shows the numbers each step stands for, and the table holds the same counts, so colour is never the only key. A selected cell gets a white 7 px halo under a 3 px Ink 950 outline.
- **Created vs resolved**: a Brand 600 line over a soft Brand gradient area (created) vs a Green 600 dashed line (resolved). Both lines are ≥ 5.2:1 on white.
- **Category rings** (§12.6): each category's ink (`cat-*`) on its tint track.

### 2.5 Air quality categories (Phase 14.2)

The usual hues of the air quality index (green, yellow, orange, red, purple, maroon), taken from our ramps. A category is always icon + label + colour, never colour alone. The chip is the label on a tint. The swatches only decorate the scale bar (`aria-hidden`) and the legend, always next to text that says the same, so the light Amber 400 swatch carries no meaning on its own. The hues overlap with some report statuses, but air quality never appears on a report, and its chips carry their own icons and labels.

| Category | Label (bs) | Range | Lucide icon | Chip: text on tint | Contrast | Swatch |
|---|---|---|---|---|---|---|
| good | Dobar | 0–50 | `smile` | Green 700 #14663A on Green 50 #EDF9F1 | 6.49 | Green 500 #1F9D55 |
| moderate | Umjeren | 51–100 | `meh` | Amber 700 #8A5300 on Amber 50 #FFF8E6 | 5.97 | Amber 400 #FFC23D |
| sensitive | Nezdrav za osjetljive grupe | 101–150 | `frown` | Orange 700 #A8461A on Orange 50 #FFF0E6 | 5.30 | Orange 500 #F26B2A |
| unhealthy | Nezdrav | 151–200 | `triangle-alert` | Coral 700 #A1293C on Coral 50 #FFF4F4 | 6.73 | Coral 600 #C13D4F |
| very_unhealthy | Vrlo nezdrav | 201–300 | `octagon-alert` | Brand 800 #552190 on Brand 50 #F8F5FF | 9.72 | Brand 700 #6F33B7 |
| hazardous | Opasan | 301+ | `siren` | Coral 900 #5C0C1C on Coral 100 #FEE6E7 | 11.60 | Coral 900 #5C0C1C |

The labels agree with „kvalitet zraka" (masculine). The meanings under „Šta znače kategorije" are the US EPA's descriptions in Bosnian, credited as such.

---

## 3. Typography

| Role | Family | Notes |
|---|---|---|
| Everything: display, headings, UI, body | **SF Pro** (the system font on Apple devices) → **Inter Variable** everywhere else | One family, for the iPhone feel the owner asked for. Apple's licence does not allow serving SF Pro as a web font to other devices, so Inter, whose optical-size axis switches to its Display cut at large sizes, is the closest open match. Both cover Latin Extended (č ć ž š đ) and Cyrillic. |
| Monospace (refs, codes) | `ui-monospace, SFMono-Regular, "Cascadia Code", Consolas, monospace` | `#10042`, request IDs |

Stack (`--font-sans`; `--font-display` and `--font-heading` alias it): `-apple-system, BlinkMacSystemFont, "Inter Variable", "Inter", ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`. Manrope is no longer used. Inter is self-hosted through Fontsource (`@fontsource-variable/inter/standard.css`: weight 100–900 plus optical size), split by `unicode-range` so only the subsets a page needs are downloaded, with `font-display: swap`. `html` sets `font-optical-sizing: auto`.

Weights sit a notch above default (owner's request): body **450** (set on `html`), card titles 650, labels and buttons 700, headings 700–800 with negative tracking. `html` tracking is −0.011em. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`.

| Token | Size (mobile → desktop) | Line height | Tracking | Weight |
|---|---|---|---|---|
| `display-xl` | 40 → 76 px (`clamp`) | 1.02 | −0.038em | 800 (onboarding headline) |
| `display` | 32 → 52 px | 1.05 | −0.032em | 800 |
| `h1` | 30 → 40 px | 1.10 | −0.028em | 800 |
| `h2` | 23 → 30 px | 1.16 | −0.022em | 750 |
| `h3` | 19 → 22 px | 1.25 | −0.017em | 700 |
| `title` | 17 px | 1.35 | −0.014em | 650 (card titles) |
| `body-lg` | 18 px | 1.55 | −0.012em | 450 |
| `body` | 16 px | 1.50 | −0.011em | 450 |
| `body-sm` | 15 px | 1.45 | −0.009em | 450 |
| `caption` | 13 px | 1.38 | −0.004em | 450 (500–600 in chips) |
| `overline` | 12 px | 1.30 | 0.045em, uppercase | 700 (sparingly) |
| `kpi` | 36 → 52 px | 1.0 | −0.04em | 800, `tabular-nums` |

Fluid sizes use `clamp()`; the exact expressions live in `index.css`. `.text-gradient` clips `--gradient-cta` to text, for large display text only (both ends ≥ 4.96:1 on white): the onboarding headline accent and the city name in the home headline.

Rules: inputs are ≥ 16 px (prevents the iOS zoom; enforced globally). Minimum text is 12 px. The only exception is the pill-nav labels and count badges at 11 px bold (the iOS tab-bar convention), always attached to an icon. Reading measure is ≤ 72ch. Numbers in tables and KPIs use `tabular-nums` and are right-aligned in tables.

---

## 4. Categories

### 4.1 Visual identity

Each category has a **glyph** (24 px grid, Lucide-compatible stroke) shown in a **tinted tile** using its family colour: 24 / 32 / 40 / 56 px with corners of about 30% (7 / 10 / 12 / 17 px). Category colour appears only in tiles, chips, pickers, the home category tiles and the analytics category rings. Map markers use **status** colour, so the two meanings never compete. Every family ink passes ≥ 5.3:1 on its tint.

### 4.2 Families and categories (17)

| Family | Tile tint / ink | Category (spec §9) | Glyph | Default severity | Safety hint |
|---|---|---|---|---|---|
| Ceste i saobraćaj | Iris 100 #E7ECFE / Iris 700 #3F50B4 | Oštećenja cesta | custom `road-crack` | MEDIUM | — |
| | | Udarne rupe | custom `pothole` | MEDIUM | Deep hole on a carriageway: warn drivers, call the responsible service |
| | | Oštećeni trotoari | custom `sidewalk` | MEDIUM | — |
| | | Oštećena autobuska stajališta | custom `bus-stop` | LOW | — |
| | | Problemi sa saobraćajnom signalizacijom | Lucide `traffic-cone` | HIGH | Traffic light out at a junction: call police (122) |
| Javna rasvjeta | Amber 100 #FFF4D6 / Amber 700 #8A5300 | Pokvarena javna rasvjeta | custom `streetlight` | MEDIUM | Exposed cables: keep away, call the service |
| Otpad i čistoća | Olive 50 #F1F5E3 / Olive 700 #5A6B1F | Divlje deponije | custom `dump-pile` | MEDIUM | — |
| | | Neodvezen otpad | custom `bin-full` | LOW | — |
| Voda i kanalizacija | Aqua 100 #D5F3FA / Aqua 700 #056877 | Problemi s vodovodom | Lucide `droplets` | HIGH | Burst pipe: call the water utility's on-call line |
| | | Problemi s kanalizacijom | custom `manhole` | MEDIUM | An open manhole is dangerous: mark it, call on-call service |
| Javni prostori i zelenilo | Green 100 #E6F6EC / Green 700 #14663A | Oštećena dječija igrališta | custom `swing` | MEDIUM | Equipment that can injure children: warn others |
| | | Zapuštene zelene površine | Lucide `trees` | LOW | — |
| | | Oštećene javne klupe | custom `bench` | LOW | — |
| | | Oštećenja javnih objekata | Lucide `landmark` | MEDIUM | — |
| Pristupačnost | Brand 100 #EFE9FE / Brand 700 #6F33B7 | Nepristupačnost osobama s invaliditetom | Lucide `accessibility` | MEDIUM | — |
| Okoliš | Coral 100 #FEE6E7 / Coral 700 #A1293C | Buka i zagađenje | custom `noise-wave` | MEDIUM | — |
| Ostalo | Ink 100 #F1F4F8 / Ink 700 #424E60 | Ostali komunalni problemi | Lucide `circle-ellipsis` | LOW | — |

The picker groups categories by family, offers a search field, and shows a one-line "kada odabrati" hint per card. It ends with: „Nisi siguran/na? Odaberi najbliže — službe mogu promijeniti kategoriju." Safety hints come from the database (`categories.safety_hint`) and show as an inline notice in step 2 when relevant. Emergency numbers must be verified before launch (ARCHITECTURE G-22).

---

## 5. Space, layout, breakpoints

| Token | Values |
|---|---|
| Spacing scale (4 px base) | 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 |
| Page gutters | 16 px (< 640), 24 px (640–1279), 32 px (≥ 1280) |
| Content max width | ≤ 1200 px for app pages (the home uses 1152 px), 720 px for text pages and forms (the auth card 448 px), full-bleed for the map |
| Grid | 4 columns (mobile), 8 (tablet), 12 (desktop); gap 16 / 24 |
| App shell | Phones and tablets: glass top bar 60 px; floating pill nav 64 px tall, 12 px above the safe area (content reserves `--app-bottomnav-h` = 80 px + `env(safe-area-inset-bottom)`). Desktop (≥ 1024): floating glass sidebar in a 272 px column (12 px inset, radius 28 px); top bar 72 px (`--app-header-h`). |
| Map split view | List panel 400 px (lg) / 440 px (≥ 1536). Map fills the rest. |

| Breakpoint | Min width | Layout behaviour |
|---|---|---|
| base | 0 | Single column, glass top bar, floating pill nav, bottom sheets |
| `sm` | 640 | Two-column card grids where useful. Dialogs become centred (bottom sheets below 640). |
| `md` | 768 | The pill nav stays. |
| `lg` | 1024 | **The floating sidebar replaces the pill nav.** Map split view. Two-column detail pages. Onboarding and auth switch to two columns (auth adds the glass brand panel). |
| `xl` | 1280 | Three-column editorial sections, wider tables |
| `2xl` | 1536 | Wider map list, KPI rows of 5–6 |
| `3xl` | 1920 | Content capped and centred. The map gains width. No stretched text. |

Visual QA always covers **390, 768, 1440 and 1920 px**, plus 320 px for overflow checks (`TESTING.md` §8).

---

## 6. Shape, elevation, layering

Corners are generous and continuous-looking (Apple); every action is a capsule (iOS).

| Token | Value | Use |
|---|---|---|
| `radius-xs` | 6 px | Tiny inner marks (unused so far) |
| `radius-sm` | 10 px | Inline links (focus shape), small glyph tiles |
| `radius-md` | 14 px | Menus, tooltips, thumbnails, square icon buttons, skeletons |
| `radius-lg` | 18 px | Report cards, KPI tiles, list rows, toasts, popovers |
| `radius-xl` | 22 px | Centred dialogs, 36–40 px icon tiles |
| `radius-2xl` | 28 px | `.surface-card`, inputs (a capsule at 52 px), bottom-sheet top corners, the floating sidebar, CTA cards |
| `radius-3xl` | 36 px | Category and institution tiles, the auth brand panel |
| `radius-4xl` | 44 px | Spare (unused so far) |
| `rounded-full` | capsule | Buttons, nav items, badges, status pills, avatars, search fields, switches |

Shadows are soft, diffuse and tinted with Ink 900 (`…` below = `rgb(24 34 50`), never pure black. The glow is tinted with Brand 600.

| Token | Value | Use |
|---|---|---|
| `shadow-xs` | `0 1px 2px … / .05)` | Small capsules and tiles on glass |
| `shadow-sm` | `0 1px 2px … / .04), 0 3px 10px -3px … / .07)` | Avatars, the glass search field, floating round buttons |
| `shadow-md` | `0 2px 4px -1px … / .04), 0 12px 28px -10px … / .12)` | Card hover (pointer devices), map controls |
| `shadow-lg` | `0 4px 12px -4px … / .06), 0 24px 56px -18px … / .18)` | Floating sidebar, auth panel, popovers, toasts |
| `shadow-xl` | `0 32px 80px -24px … / .26)` | Dialogs, bottom sheets, onboarding illustration frames |
| `shadow-card` | `0 1px 1px … / .03), 0 8px 24px -10px … / .10)` | `.surface-card` |
| `shadow-glow` | `0 14px 36px -12px rgb(136 72 218 / .5)` | Gradient CTA cards, numbered step badges, the workspace entry |
| `shadow-nav` | 1 px inset white top highlight + `0 18px 40px -14px … / .28), 0 2px 8px -2px … / .08)` | The floating pill nav |

**Surfaces**

- **Canvas and white cards** (Apple's "inset grouped"): grouped content sits on `.surface-card` (white, radius 28 px, `shadow-card`, a 5% Ink hairline drawn as an inset outline) on the canvas, which shows between cards. Feed items and KPI tiles inside lists use radius 18 px with an Ink 200 hairline. Cards never nest inside cards.
- **Glass** (`.glass`): white at 70% with `backdrop-filter: blur(22px) saturate(1.7)` and a 65% white hairline; 94% white where `backdrop-filter` is unsupported. Glass is for floating chrome only: the mobile top bar, the pill nav, the desktop sidebar, search fields, the auth brand panel, small floating controls and chips inside illustrations. Never for content cards, never glass on glass. Text on glass must keep its ratio over the darkest content that can scroll behind it: 70% white over black ends near `#B3B3B3`, where Ink 600 drops to 2.84:1 and Ink 800 holds 5.79:1.
- **Hover**: `translateY(-1 to -2 px)` + `shadow-md`, on hover-capable pointers only (Tailwind v4 gates `hover:` behind `@media (hover: hover)`).

Elevation signals layering and interaction, not decoration; the brand glow is reserved for gradient CTAs.

Z-index scale: `effects −10 (inside an isolate root) · base 0 · raised 10 · sticky 20 · header 30 · bottom-nav 40 · offline banner 45 · overlay 50 · sheet 60 · popover 70 · toast 80 · tooltip 90 · skip link 100`. The Leaflet container gets `isolation: isolate`, so its internal z-indices (up to ~1000) never leak above app overlays.

---

## 7. Motion

| Timing | Use |
|---|---|
| 150 ms | Press feedback (lip, scale), hover, colour changes |
| 200 ms | Navigation state, toggles, the switch, chips, card lift |
| 250 ms | Step copy cross-fade (onboarding) |
| 480 ms | `animate-pop` entrances (spring easing) |
| ≤ 520 ms | Success animation only |
| 5.6 s | One onboarding step |
| 7–64 s | Ambient cycles (§8.2) |

| Easing | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entering |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exiting |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Moving |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | A small overshoot: switch thumb, `animate-pop`, the vote icon pop (`animate-vote-pop`, 280 ms) |
| Motion spring, stage | `{ stiffness: 260, damping: 26 }` | Onboarding illustration in and out (details use livelier springs, stiffness 380–500) |
| Motion spring, sheet | `{ stiffness: 420, damping: 42 }` | Bottom sheet snap |

| Interaction | Motion |
|---|---|
| Page change | Content fades in (140 ms) with an 8 px rise. **No exit animation**, so navigation never waits. |
| Buttons | Lip press: the button moves down 3 px and its 4 px lip shrinks to 1 px (150 ms). Subtle and tertiary buttons scale to .97. Spinner only after 300 ms of pending (avoids flashes). |
| Navigation | The active capsule and colours change in 200 ms. Items scale to .95 on press; the „+" presses like a button. |
| Vote | The icon pops (`animate-vote-pop`). The count rolls up or down (`animate-count-in-*` / `animate-count-out-*`, 200 ms): the old number leaves as an aria-hidden copy. The capsule fill transitions. The count change is announced in an `aria-live` region. |
| Bottom sheet | Spring snap with velocity-aware snapping (peek / half / full). Buttons do the same without dragging. |
| Filters | Chips animate layout (200 ms). List items fade in with a 20 ms stagger (max 8). |
| Wizard | Progress segments fill (280 ms). Steps cross-fade with a 12 px slide. |
| Onboarding | Steps auto-advance every 5.6 s while a progress segment fills (`fill-x`, linear). The illustration springs in (fade, 24 px rise, −2.5° tilt, scale .95) and out; its details stagger in. Hover pauses the timer; the pause button stops everything (§12.8). |
| Entrances | `animate-pop` (fade, scale .92, 8 px rise). Lists stagger by 35 ms, capped at 10 items. |
| Success | The check badge springs in; 14 confetti pieces burst outward over 1.2 s (none under reduced motion) |
| Skeletons | `animate-pulse-soft` (1.6 s). Static under reduced motion. |
| Card hover | `translateY(-1 to -2 px)` + `shadow-md`, hover-capable pointers only |
| Gallery | Thumbnail → lightbox shared-layout zoom. Swipe on touch, arrows on keyboard. |
| Ambient | The aurora turns and drifts slowly (18–64 s cycles, §8.2). Nothing spins in 3D (ADR 022). |

Two switches reduce motion: the OS setting (`prefers-reduced-motion: reduce`) and the in-app „Smanji animacije" (Postavke → Pristupačnost, stored per device as `html[data-motion="reduced"]`). Either one cuts every CSS animation and transition to a single 0.01 ms iteration, so the aurora renders as a still image, and stops auto-advance. An element whose resting style differs from its animated look must still read correctly when its animation is cut (use a fill mode or a sensible resting style). Animate with CSS keyframes from the `--animate-*` tokens; the rule above covers them. Motion is used only by the onboarding walkthrough and the report wizard, inside `MotionScope` (`components/effects/MotionScope.tsx`): `LazyMotion` with `domAnimation` features loaded after the first paint, strict mode (`m.*` components only), and `<MotionConfig reducedMotion>` following the OS ("user"), forced to "always" by the in-app switch. This keeps Motion out of the entry chunk (`PERFORMANCE.md` §1); ESLint rejects Motion imports anywhere else.

---

## 8. Imagery

### 8.1 Photos and illustrations

- **City covers:** real photographs that are the owner's own or properly licensed (CC0 / CC BY / CC BY-SA). Attribution is stored in `cover_attribution` and shown as a small "Foto: autor · licenca" link wherever a cover appears. The only treatment is a bottom gradient for text legibility (functional). No colour filters, no stock look.
- **Report photos:** 4:3 crop in cards, original ratio in the lightbox. LQIP blur-up from the stored 16 px placeholder. Responsive `srcset` (400/800/1600 WebP).
- **No photo:** the category media placeholder (category tint, large glyph, faint contour lines). Honest, consistent, and never a grey box.
- **Illustrative photos** in demo data are always labelled „Ilustrativna fotografija".
- **Onboarding illustrations** are drawn in code (SVG and UI pieces, palette colours only) and show how the app works. The names and numbers in them are examples, never data. They carry no „Ilustracija" tag: the owner removed it on 2026-12-05, since the frames are plainly mock-ups of the app and not reports.
- **No generic stock illustrations.** Empty states use icon compositions from our icon set.

### 8.2 Background effects (aurora)

The owner asked for a turning blur gradient. It is decoration, so it follows strict rules.

**No 3D** (owner, 2026-12-06, ADR 022): v2 also had CSS 3D shapes (an extruded brand pin, glossy orbs, a tumbling ring, a glass cube and a hero scene on the auth panel). The owner asked to remove all of them ("everything that spins"), and nothing replaced them. Do not bring back 3D shapes, WebGL scenes or a mascot without a new owner decision.

**Aurora** (`components/effects/Aurora.tsx`): a conic swirl (Brand 400 → Iris 400 → Aqua 300 → Coral 300), blurred 72 px and turning once every 48 s; three radial light pools (purple, aqua, coral) drifting on 18 / 22 / 26 s cycles; a canvas veil that keeps the field light, so dark text over it stays legible; a 7% film grain (inline SVG, no request) against banding.

| Intensity | Where | Settings |
|---|---|---|
| `vivid` | Onboarding, the splash screen, auth pages | Swirl 60%, light pools 70–80%, veil 35% |
| `soft` | Fixed behind every page of the app shell (`PublicShell`) | Swirl 30%, light pools 35–50%, veil 55% |

Rules:

- **Flat layers only:** no WebGL (no three.js, no canvas) and no CSS 3D (`preserve-3d`, perspective scenes). The aurora is a few flat layers animated by CSS keyframes, which keeps the bundle and battery cost low on phones.
- **Compositor-only animation:** only `transform` and `opacity` animate. The aurora has a single blur (the swirl); the light pools are radial gradients without filters; `will-change` is set only on the swirl.
- **Decorative only:** every layer is `aria-hidden`, has `pointer-events: none` and sits at `-z-10` inside an `isolate` root. White text never sits on the aurora; small text over it is Ink 600 or darker.
- **Still under reduced motion** (OS or in-app, §7): the aurora renders as a static frame.
- **Pausable (WCAG 2.2.2):** moving content that starts automatically and lasts more than 5 s must be stoppable. Ambient motion stops with either reduced-motion switch. Wherever content auto-advances for more than 5 s, an on-screen pause button is mandatory; on the onboarding it freezes every animation on the page, the aurora included.

---

## 9. Iconography

- **Lucide 1.x** for UI icons. Stroke **2** (Lucide's default, a notch bolder than v1's 1.75, to match the heavier type); 2.25–2.75 for small or emphasised icons (status pills, the active nav item, the „+"); 1.6 for large decorative icons in empty states. Sizes 16–24 px (18 in buttons, 21–22 in navigation). Icon-only buttons always have an accessible name.
- **Custom category glyphs** (`road-crack`, `pothole`, `sidewalk`, `bus-stop`, `streetlight`, `dump-pile`, `bin-full`, `manhole`, `swing`, `bench`, `noise-wave`) are drawn on Lucide's 24 × 24 grid with a 1.75 stroke (1.85 inside category tiles), round caps and joins, and 2 px padding. They live in `components/brand/glyphs` as React components with the same props as Lucide icons, reviewed at 16, 24 and 40 px.
- No emoji as icons.

---

## 10. Components

### 10.1 Primitives (shadcn source, Radix behaviour, our tokens)

Button · IconButton · Input · Textarea (autosize) · Select · Checkbox · RadioGroup · Switch · Tabs · SegmentedControl (custom) · Dialog (bottom sheet below 640 px) · AlertDialog · Sheet (desktop side panel) · DropdownMenu · Popover · Tooltip (desktop enhancement only, never the sole carrier of information) · Toast (sonner) · Avatar · Badge · Chip · Progress · Skeleton · Separator · Accordion · Table · Pagination · Breadcrumbs.

**Button spec** (capsules, weight 700, tracking −0.01em):

| Variant | Use | Style |
|---|---|---|
| `primary` | One per view region (submit, „Prijavi problem") | `--gradient-cta` fill, white text, Brand 800 lip; hover brightens |
| `secondary` | Alternative actions | White, 1 px Ink 200 ring with an Ink 200 lip, Ink 900 text |
| `ink` | A strong neutral action | Ink 900 fill, white text, Ink 950 lip |
| `subtle` | Low-emphasis brand actions and toggles („Prati") | Brand 50 fill, Brand 700 text, no lip; `aria-pressed` → Brand 100 |
| `tertiary` | Low-emphasis actions | Text only (Ink 800) with a 5% ink hover tint |
| `danger` | Destructive actions (always behind a confirm) | Coral 600 fill, white text (5.19:1), Coral 800 lip |
| `inverse` | On dark or gradient surfaces | White fill, Ink 900 text, translucent white lip |
| `link` | Inline navigation | Brand 700, semibold, underline on hover |

Sizes: `sm` 36 px (dense desktop only), `md` **48 px** (default), `lg` 56 px (mobile sticky actions, onboarding); icon buttons 48 × 48 (`icon`) and 40 × 40 (`icon-sm`). Loading: a spinner revealed after 300 ms, the label kept invisible for width stability, `aria-busy`. Disabled: 45% opacity, no lip, no press movement.

**The lip** (from Duolingo): a solid 4 px bottom shadow one step darker than the fill (`0 4px 0 0`). On press the button moves down 3 px and the lip shrinks to 1 px, so every tap feels physical. It is used on primary, secondary, ink, danger and inverse buttons, the nav „+" (3 px) and celebratory pills (e.g. „Riješeno!" in the onboarding). Subtle, tertiary and link buttons have no lip and scale to .97 instead.

| Control | Spec |
|---|---|
| Input / Textarea | 52 px tall, radius 28 px (a capsule for single-line inputs), white fill, 1 px `--input` border (3.31:1). Hover: Ink 600 border. Focus: Brand 600 border + 4 px Brand 500/20 halo. Invalid: Coral 600 border via `aria-invalid`. Disabled: Ink 100 fill. Text 16 px; placeholder Ink 500, never the only label. |
| Form field | Label above (body-sm 700, Ink 900), optional marker „Nije obavezno", hint (caption, Ink 600), error (body-sm 600, danger text, with an icon), all linked by `aria-describedby`. Passwords have a show/hide toggle. |
| Checkbox | 22 px, radius 7 px, 1.5 px `--input` border. Checked: Brand 600 fill + white check. The hit area grows to ≥ 44 px with the label. |
| Switch | iOS geometry 51 × 31 px with a 27 px thumb on a spring. Off: Ink 500 (3.94:1). On: Brand 600. Enlarged hit area. |
| Badge | 28 px capsule, caption 600: neutral (Ink 100 / Ink 700), brand (Brand 100 / Brand 700), outline, warm (Cream 200 / Amber 700), inverse (Ink 900 / white), danger · warning · info · success (tint / `-fg`). |
| Dialog / Sheet | Bottom sheet below 640 px (28 px top corners, grab handle), centred dialog above (22 px), `shadow-xl`, `--overlay` scrim |
| Toast | White, radius 18 px, Ink 200 hairline, `shadow-lg`, a primary action button |
| Tooltip / Popover | Tooltip: Ink 950 with white caption text, radius 14 px. Popover: white, radius 18 px, `shadow-lg`. |
| Skeleton | Ink 200 at 80%, radius 14 px, `animate-pulse-soft` |

**Every interactive component specifies** its states: default · hover · focus-visible · active · disabled (with an explanation where possible) · loading · error · selected.

### 10.2 Signature components

| Component | Anatomy and behaviour |
|---|---|
| **AppHeader** | Phones: a sticky glass bar (60 px) with the app-icon mark, a city capsule (pin, city name, chevron; opens the city picker), search, and the bell with an unread badge (Coral 600, white, 11 px bold). Desktop (72 px, transparent on the canvas): a glass capsule search field (current city, submit-based), the primary „Prijavi problem" button, the bell and the avatar for signed-in users, „Prijavi se" (secondary) for guests. |
| **BottomNav** (pill nav) | A floating glass capsule centred above the safe area: 64 px tall, never full width, `shadow-nav`. Početna · Mapa · **„+"** · Analitika · Profil. Items are 60 × 52 px capsules with an icon and an 11 px label; the active item is an Ink 900 capsule with a white icon and label and a heavier stroke. The „+" is a 52 px `--gradient-cta` circle with a 3 px lip, icon-only, named „Prijavi problem". Notifications live behind the header bell (ADR 019). Phones and tablets only (< 1024 px). Hidden on `/prijavi` and in the workspace. |
| **Sidebar** | Desktop (≥ 1024 px): a floating glass panel (272 px column, 12 px inset, radius 28 px, `shadow-lg`), the large-screen sibling of the pill nav. Logo · city card (gradient tile with a pin, „Odaberi grad", city name; opens the city picker) · primary nav (Početna, Mapa, Prijave, Riješeno, Inicijative, Grad u brojkama, Oglasna ploča, Institucije) · a „Nalog" group for signed-in users (Aktivnosti with an unread badge, Profil, Postavke) · staff entry „Radni prostor" (gradient capsule) · user card. Guests get „Prijavi se" and „Registruj se". The active link is an Ink 900 capsule, as in the pill nav. Before a city is chosen, the city links lead to the city picker and none of them is marked current (pill nav too). |
| **CitySwitcher** | The city picker page (`/gradovi`), opened from the header city capsule and the sidebar city card: a search field (diacritic-insensitive) and white cards with the city's code tile, name, kind (Grad / Distrikt) and active count. The current city has a Brand 500 ring and a check. The choice is remembered on the device; a signed-in user's primary city comes from the profile. |
| **AuthLayout** | Desktop: a glass brand panel (radius 36 px) with the logo at the top and, at the bottom, the slogan („Bolji grad počinje od nas.") and three benefit points; the form sits on a white `.surface-card` (max 448 px) over the vivid aurora. Phones: the logo and the form card only. |
| **Onboarding stepper** | Illustration stage + step copy + segmented progress: four segment buttons (32 px hit area) that fill while a step plays, a glass pause/play button, swipe on the stage. Carousel semantics, §12.8. |
| **Aurora** | Background effect, §8.2 |
| **StatusPill** | Icon + label on the status tint, sm 24 px / md 28 px capsule. The overlay variant adds a ring and a shadow on photos. Never colour-only. |
| **CategoryGlyph** | Tinted tile + glyph, 24/32/40/56 px, with an accessible label when standalone |
| **ReportCard: Feed** | White card, radius 18 px, Ink 200 hairline · 4:3 photo (or placeholder) with the StatusPill overlay top-left · category glyph, name and relative time · title (2 lines) · address (MZ) · footer: SupportCapsule, comment count, follow and save icon buttons. The whole card is a link. Inner buttons sit above it and have their own names. |
| **ReportCard: Row** | 72 px thumb · title · meta · status. The selected state shows a Brand 50 background and a left accent bar (map list, desktop lists). |
| **ReportCard: MapPreview** | Shown in the bottom sheet or the desktop map panel: photo, title, category, address, status, support, date, „Detalji" button |
| **ReportCard: Resolved** | Before/after thumbnails, "Riješeno za 12 dana", institution chip, on the cream surface. Used in „Uspješno riješeni problemi". |
| **SupportCapsule / VoteControl** | `▲ Podržavam` (count) `▼`. Two toggle buttons with `aria-pressed` (an active „Podržavam" turns Brand 50 with Brand 800 text). The net count sits in a live region. An explainer says "Glas izražava prioritet, ne potvrđuje tačnost". Disabled with a reason for authors, guests (opens the sign-in prompt) and closed reports. |
| **Timeline** | A vertical "journey". Nodes are status-solid circles with the status icon (glyph colours per §2.3). The connector fills up to the current status. Entries: status change (institution chip, reason, evidence thumbnails), official response (highlighted card with the institution seal), citizen feedback, reopen. Future steps are faint ("Sljedeće: Planirano"). |
| **OfficialResponse** | Cream card (warm surface, Cream 200 hairline), institution logo and name, a "Službeni odgovor" label with a verified or **Simulacija** badge, optional officer name and title |
| **InstitutionHeader** | Logo, name, type, badge, jurisdiction chips, call/e-mail actions, KPI tiles (with N) |
| **KpiTile** | Label · one large number in the `kpi` style (800, tabular) · delta with an arrow and words (Green 700 / Coral 700 text, never colour alone) · ⓘ methodology popover · optional 7-day sparkline |
| **ChartCard** | White `.surface-card`: title, one-sentence takeaway, chart, „Prikaži kao tabelu" toggle, empty and insufficient-data states |
| **MapMarker / ClusterMarker** | Pin with the category glyph, status fill and badge shape. Cluster: rounded square with the count and a status-proportion ring (P1). Focusable with labels. |
| **MapControls / MapLegend** | Locate, reset view, layers. The legend lists statuses with icon, label and count. |
| **BottomSheet** | Non-modal (map) or modal (actions). Snap points, grab handle **plus** expand/collapse buttons (WCAG 2.5.7), focus management, Esc to collapse, `inert` background for the modal variant |
| **FilterBar / FilterSheet** | Desktop: inline controls. Mobile: a „Filteri (3)" button opening a sheet, with active filters as removable chips. All filters are reflected in the URL. |
| **ImageUploader** | „Fotografiši" (camera capture) and „Iz galerije" buttons, thumbnails with a progress ring, remove, "postavi kao naslovnu", a privacy hint, error states (format, size, offline queued) |
| **Gallery / Lightbox** | Scroll-snap carousel with an index indicator. Fullscreen lightbox with swipe, arrow keys, close and alt text. |
| **BeforeAfter** | Comparison slider (`role="slider"`, arrow keys, ±10% buttons), labelled „Prije" / „Poslije" |
| **LocationPicker** | The map moves under a **fixed centre pin** (precise on touch). „Koristi moju lokaciju" (asks permission only on tap), submit-based address search, reverse-geocoded address preview, out-of-coverage warning |
| **WizardShell** | Close (with a "sačuvati nacrt?" prompt), step title, segment progress („Korak 2 od 6"), sticky bottom actions above the keyboard and safe area |
| **SimilarReports** | „Možda je već prijavljeno": compact cards with distance and status, „Podrži ovu prijavu" / „Ovo je drugi problem" |
| **EmptyState / ErrorState** | An icon in a 64 px circle with a dashed halo (Ink 100, or Brand 50 for good news), an h3 title, one line of guidance, one primary action. ErrorState uses the danger tint and adds retry and a collapsible request ID. |
| **DemoBanner / SimulationBadge** | A slim cream banner (Amber 700 text, 6.24:1) in demo mode, dismissible per session. A cream „Simulacija" badge (Amber 700 on Cream 200, 5.82:1) on simulated institutions and official content. |
| **OfflineBanner** | A sticky Ink 950 bar: „Nema internet veze. Neke radnje trenutno nisu dostupne." Drafts show „Nije poslano". |
| **ConfirmDialog** | States the consequence („Prijava će biti označena kao riješena i svi pratioci će dobiti obavijest"). Destructive confirmations use the danger variant. Account deletion requires typing „OBRIŠI". |
| **DataTable** (workspace) | Sticky header, sortable columns (server-side), right-aligned numbers, row hover and selection, density toggle, empty and loading rows, keyboard row navigation |

---

## 11. Patterns

| Pattern | Rule |
|---|---|
| First run | Guests land on the onboarding (`/`). „Započni" opens their city home (the last city on this device, otherwise the city picker); „Prijavi se" opens sign-in. Signed-in users skip it. The walkthrough stays reachable at `/o-platformi`. |
| Loading | Skeletons shaped like the final content for lists, cards and detail pages. Inline spinners only for button-level actions. Never a full-page spinner after the first paint. |
| Empty | Explain why, what it means, and offer one useful action (e.g. „Promijeni filtere" / „Prijavi problem") |
| Error | Plain-language message, retry, keep the user's input. Field errors inline plus an error summary on submit. |
| Confirmation | Required for destructive actions, status changes that notify people, role and membership changes, and moderation actions |
| Success | Toast for small actions (saved, followed). A dedicated success screen for report submission, with the reference number and „Prati status". |
| Forms | Visible labels, helper text, inline validation on blur, no placeholder-only fields, autofill attributes, correct `inputmode`/`type` |
| Navigation | One primary action per screen. „Prijavi problem" is always one tap away (the pill-nav „+" on phones, the header button on desktop). Back behaviour preserves scroll and filters (React Router scroll restoration + URL state). |
| Permissions | Ask for location or camera **in context**, after a short explainer, never on page load. Handle denial gracefully (manual map selection). |
| Truncation | Two-line titles with the full text available (detail page / `title` attribute where appropriate) |
| Long unbroken text | An e-mail address shown on its own uses `EmailAddress` (breaks after „@", anywhere only as a last resort); a sentence that interpolates one gets `wrap-anywhere`. Unbreakable strings must never widen the layout (VA-25). |
| Tables vs cards | Workspace: tables from 1024 px, compact rows below (a fixed-width table is cut off on phones). Citizen app: lists and cards. Analytics: chart plus table. |

---

## 12. Page blueprints

### 12.1 City home (`/:city`)

| Mobile (390) | Desktop (1440) |
|---|---|
| 1. Glass header · 2. **Greeting**: „Dobro jutro" / „Dobar dan" / „Dobro veče" (+ the first name when signed in), then the h1 „Šta se dešava u Sarajevu" with the city in `.text-gradient` · 3. **KPI card** (white): overline „Aktivne prijave", one big bold number (`kpi`, counting up), one line of context; the pulse figures (U rješavanju · Riješeno ovaj mjesec · Inicijative\*) as small numbers underneath once report data exists · 4. **Quick report card** (`--gradient-cta`, white text): „Vidiš problem? Prijavi ga za par dodira." + a white capsule „Prijavi problem" · 5. **Category tiles** „Šta možeš prijaviti": 2 columns of white tiles (glyph + name) that open the wizard with that category; 8 shown, „Sve kategorije" expands · 6. **Feed**: „U tvojoj blizini" (with permission) or „Najnovije u Sarajevu", 3 row cards + „Pogledaj sve", then „Prioriteti zajednice" (top 3 by support) · 7. Map preview (lazy, 16:9) · 8. „Pozitivne promjene" (cream surface, resolved cards) · 9. „Ko rješava probleme u Sarajevu" (institutions, with Simulacija badges) · 10. „Kako funkcioniše" (3 numbered steps + „Pogledaj kratki vodič") · 11. „Obavještenja na snazi" (up to 3, §12.12) and Inicijative\* · 12. Footer (about, contact, privacy, terms, sources, map attribution) | Floating sidebar + content (max 1152 px). Greeting left-aligned. KPI card and quick report card side by side (1.2 : 1). Category tiles in 4 columns. Feed and priorities in two columns. Wide map preview with a legend. Resolved as a 3-column grid. Institutions in 2 columns. News and initiatives side by side. |

\* only when the initiatives module is enabled. Never shown as 0 or a placeholder.

„Zrak danas" (Phase 14.2, §12.11) comes after the report sections and before the initiatives, only while air quality is on. „Obavještenja na snazi" (Phase 14.3, §12.12) sits right after „Najnovije", below the first screen on phones; it loads lazily and stays hidden when nothing is in force.

In the SubPilot spirit: one dominant number per card, generous white space, the canvas visible between cards. Deviation from spec §23: the greeting and the two highlight cards take the place of the photo hero („Zajedno za ljepši …" with the „Istraži mapu" secondary CTA); the map stays one tap away in the pill nav (ADR 019).

### 12.2 Map (`/:city/mapa`)

- Mobile: full-bleed map below the top bar, a „Filteri" button with an active-count badge, a quick status toggle, right-side controls (locate, reset, layers), and a BottomSheet (peek: „47 prijava u ovom području" · half: list · full: list). Tapping a marker shows MapPreview in the sheet.
- Desktop: sidebar · list panel (filters, sort, virtualised Row cards, count) · map. The selected marker and row are highlighted together. Hover on a row highlights its marker.
- **Built today (Phase 12.2 included):** a full-bleed map with the filters floating on top: a „Prikaz mape" segmented switch („Svaka prijava" / „Prijave po području", `?prikaz=podrucja`; until 2026-12-11 „Markeri" / „Toplotna mapa", whose `?prikaz=toplotna` still works), the status switch, the category select and the live count. The list panel, the snap-point sheet and the viewport in the URL are not built (PROGRESS, „Remaining E2E specs").
- **Heat map mode:** the markers give way to cells of about 300 × 300 m in the §2.4 sequential ramp, under the same filters. The bottom panel („Prijave po području") explains the cells, shows the numeric legend, and opens a table („Tabela") of the 20 busiest cells: area, address and most common category, the count with its swatch, and „Prikaži polje N na mapi", which fits the map to that cell and selects it (below 1024 px the table closes first so the cell is not hidden under it). Tapping a cell selects it too. The detail line names the count, the area, the address and the most common category, or „različite kategorije" when no category repeats. More than 2000 cells: the busiest 2000 are drawn with a note to narrow the filters.

### 12.3 Report detail (`/prijave/:number`)

- Mobile: gallery (swipe), StatusPill + category, title, meta (address/MZ, time, author or „Anonimno"), description, mini map, Timeline, official responses, comments, and a **sticky bottom action bar** (SupportCapsule · Prati · Komentariši).
- Desktop: left column (gallery, description, comments); right sticky panel (status card with the current step and estimate, support, follow and save, assigned institution, mini map, share).

### 12.4 Create report (`/prijavi`)

Six steps (spec §9) in a focused full-screen flow without app chrome. Each step is one screen with one decision. The progress indicator is always visible. The draft is saved continuously (IndexedDB). A safety notice appears where relevant. The review step shows everything with „Uredi" links per section. The success screen shows the success animation (§1.1), `SA-10042`, „Prati status", „Podijeli" and „Nazad na mapu".

### 12.5 Workspace queue (`/radni-prostor/prijave`)

Context bar (institution, city, **Simulacija** badge, link back to the public app) · KPI strip (Novo danas, Nedodijeljeno, Kasni, Čeka prvi odgovor, Zahtjevi za ponovno otvaranje) · filter toolbar · DataTable (Prioritet, #, Naslov + kategorija, Lokacija, Status, Dodijeljeno, Starost, Rok, Podrška) · a row opens the quick-triage side sheet (status change, assign, assess, official response) with „Otvori punu stranicu".

### 12.6 Analytics (`/:city/analitika`)

Charts sit in white cards on the canvas, each led by one big bold number or a one-sentence takeaway.

- Range SegmentedControl (7 d / 30 d / 90 d / godina / prilagođeno).
- KPI cards: one big number each, delta with an arrow and words, N, methodology popover.
- **Line chart**, created vs resolved (§2.4): a Brand 600 line over a soft Brand gradient area and a Green 600 dashed line. Hover or tap shows a tooltip with the date and both values, with a vertical guide. The tooltip is an enhancement; the table toggle holds the same numbers.
- **Category breakdown**: one row per category with a circular percentage ring (its share of reports in the range: the category ink on its tint track, the percentage in the centre), next to the category name and count, so the ring is never the only carrier.
- **Donut**: status mix with direct labels and the total in the centre.
- Areas ranking (horizontal bars) · **„Mjesta s najviše prijava"** (Phase 12.2): up to five heat map cells of the selected period with at least two reports each, as numbered tiles (count, area, address, most common category) with „Otvori toplotnu mapu". It is a ranked list instead of a small map, so the analytics route never loads Leaflet. A note says the heat map itself counts all reports to date · methodology accordion.

Every chart has a table toggle and a sufficiency message.

### 12.7 Institution profile (`/institucije/:slug`)

Warm InstitutionHeader · tabs: Prijave (assigned) · Službeni odgovori · Obavijesti · O instituciji (departments, hours, contacts, jurisdiction map) · KPI tiles hidden below the data-sufficiency threshold, with an explanation.

### 12.9 Initiatives (`/:city/inicijative`, `/inicijative/:id`, Phase 12.1)

Visibly not a problem report: no report status markers or marker shapes; its own status pills (icon + label on brand, iris, success or ink tints), a HandHeart icon in the nav and notifications, a soft brand-to-aqua tile with the category icon when there is no photo. **List:** h1 „Inicijative u …" (stored locative) · start button (signed in) or „Prijavi se da pokreneš inicijativu" · segmented „Aktivne / Završene" and a kind select, both in the URL · cards (cover or icon tile, status pill with icon, kind chip, „Demo" chip, title, goal, when and where, supporter and participant counts as text, the endorsement line) · skeleton, empty, empty-filtered and error states. **Detail:** photos or the icon tile · status, kind, Demo · h1 · organiser and age · description with goal, when and where (map preview only when a point exists) · „Novosti organizatora" (important ones ringed and marked „Važno") · side column: counts and the pressed toggles „Podržavam" / „Učestvujem" (or the reason they are unavailable), the endorsement block („Službeno podržava: …" with „Simulacija" for simulated institutions, or „Nije službeno odobreno" with a one-line explanation), the organiser's „Upravljanje" panel (edit, schedule, complete and cancel behind confirmations, a post form, the participant list), the staff „Službena podrška" panel (an institution select and „Službeno podrži"; once their own institution endorses it, a line naming it and „Povuci službenu podršku" instead), share and flag. The side column is sticky on desktop only while it is short (guests and citizens). **Form** (`/:city/inicijative/nova`, `/inicijative/:id/uredi`): kind tiles, title, goal, description, optional start and end, place text and an optional map point (address search on submit only), up to four photos.

### 12.10 Profiles and recognitions (`/profil`, `/korisnici/:userId`, Phase 12.3)

**Own profile:** header card (avatar, name, e-mail, verified and public/private chips, „Pogledaj javni profil" while public) · „Priznanja" card · the menu. **Public profile:** header card (avatar, h1 name, city link, join date, three stat tiles) · „Priznanja" card. **„Priznanja" card** (h2): earned recognitions as a list, one column on phones and two from `sm`. Each item is a Brand 50 tile with the recognition's icon in a white 44 px rounded square (Footprints „Prvi korak", HeartHandshake „Riješeno uz tvoju pomoć", ShieldCheck „Pouzdan izvor", SearchCheck „Provjerivač", CalendarCheck „Organizator"), the name in bold and „Kako se dobija:" with the rule in caption text. Levels 5 and 20 of „Riješeno uz tvoju pomoć" add a Brand 700 pill „5+" / „20+" (white text, 7.41:1) whose spoken text is „nivo: najmanje 5 riješenih prijava"; level 1 has no pill. Recognitions use brand tints only, never status colours, and are never colour alone (icon + name). Below the list a caption note (no points, no ranking; on the own profile also that only reports under your name count). The own profile adds a disclosure „Sva priznanja i kako se dobijaju" (44 px summary, chevron) with all five rules as a definition list (each group holds only its term, which carries the icon, and its description; VA-35), so the ones not earned yet are explained without a progress checklist. States: skeleton tiles while the own list loads, a compact error with retry, and an empty text („Još nemaš priznanja. …" on the own profile, „Još nema priznanja." on a public one).

### 12.11 Air quality (`/:city/zrak` and „Zrak danas" on the city home, Phase 14.2)

Only while the feature is on (`/meta`). **„Zrak danas"** (h2, loaded lazily after the report sections): one white card. Left: the overline „Indeks kvaliteta zraka (AQI)", the number in `kpi`, the category chip (§2.5) and the scale bar, six equal segments with a marker (decorative). Right: „Najviša vrijednost u gradu: stanica …" (just „Stanica …" when there is one) · „danas u 12:00", the source line (WAQI and the agencies as links, then „Podaci nisu u potpunosti provjereni." in bold) and the link „Sve stanice i zagađivači". Other states: a skeleton, a compact error with retry, „Nema mjerne stanice" or „Podaci o zraku trenutno nisu dostupni" with an icon tile, and „Nema svježih mjerenja" when every reading is old. **Page:** h1 „Kvalitet zraka u …" (stored locative), the lead, the source note on Brand 50, then one card per station: the h2 name, „Stanica na aqicn.org" (the host of the station's page), the number in `h1` size with the chip and the scale bar, „Mjereno: …" with a grey „Mjerenje starije od 3 sata" chip when old, „Indeks po zagađivaču" as tiles in a definition list with a note that these are indices, not concentrations, and „Podaci: …" with that station's sources. Then „Preuzeto …" and „Šta znače kategorije": the six ranges, each with its swatch, chip and meaning (only next to readings: a city without a station gets the notice alone). Empty and error states use `EmptyState` and `ErrorState`. There is no chart: WAQI's terms allow no history.

### 12.12 Notice board (`/:city/oglasna-ploca` and „Obavještenja na snazi" on the city home, Phase 14.3)

One column (max 768 px, like the news page before it). h1 „Oglasna ploča Sarajeva" (the stored genitive) and a lead; a Segmented radio group „Obavještenja" · „Vijesti" (the view in the URL as `prikaz=vijesti`); under „Obavještenja", two pill selects „Sve vrste" and „Sve institucije" (labels for screen readers: „Vrsta obavještenja", „Institucija"). The groups follow in a fixed order, each an h2 with a small grey count pill (decorative: the list announces its size) and one muted line saying what it holds: „Sada na snazi" (always shown; „Trenutno ništa nije na snazi." in a white card when empty), „Uskoro", „Ostala obavještenja" and „Arhiva" (only when they have items). The archive is collapsed behind a secondary button „Prikaži arhivu (n)" / „Sakrij arhivu" (`aria-expanded`, chevron turns). Items are the existing announcement cards: the type icon on its tint (§2.4 tints), the type in caps, the phase pill, the institution link with „Simulacija" or „Demo", the text (long text folds after three lines with „Prikaži više"), the area and the dates. Ended cards keep full-contrast text and grey out only the icon. While a new filter loads, the previous board stays at 60 % opacity (`aria-busy`). Empty board: the Megaphone empty state „Na oglasnoj ploči još nema obavještenja"; with filters: „Nema obavještenja za odabrane filtere" and „Poništi filtere". The „Vijesti" view is the old news list: the info line that demo news are invented (with the link to „Izvori podataka"), article cards with the „Demo" label, „Učitaj još".

**„Obavještenja na snazi"** on the city home: h2 and a „Oglasna ploča →" link (44 px tall), then up to three compact cards in a horizontal snap row (85 % wide on phones, 360 px from 640 px), as the old announcements strip.

### 12.13 Field work (`/zadaci`, `/pozivnica`, `/radni-prostor/radnici` and the report sheet's „Teren" tab, Phase 14.4)

- **Task state pill** (`WorkStatePill`): a 28 px capsule with icon and label, never colour alone. „Dodijeljen" (`clipboard-list`, Iris 700 on Iris 100), „Vraćen na doradu" (`undo-2`, Amber 700 on Amber 100), „Čeka pregled" (`hourglass`, Aqua 700 on Aqua 100), „Odobren" (`circle-check-big`, Green 700 on Green 100), „Otkazan" (`ban`, Ink 700 on Ink 100): the text-on-tint pairs of §2.3. The due line (`alarm-clock`) says „Rok: …", and „Rok je prošao: …" in the danger text colour once a task is overdue, so the words carry the state too.
- **„Moji zadaci"** (phone-first, one column, max 672 px): h1 and lead, then „Za uraditi", „Čeka pregled" and „Završeno u posljednjih 30 dana", each an h2 with its count. A task is one card link: category glyph, „#broj · naslov", address, state pill, due line, institution with „Simulacija".
- **Task**: a back link, the pill, h1 „#broj · naslov", the institution and due line; a callout when the work was returned (warning, with the officer's note), sent (info), approved (success) or cancelled (neutral); „Šta treba uraditi"; the photos sent; the card „Završi zadatak" with two large buttons, „Uslikaj" (a file input with `capture="environment"`) and „Iz galerije", up to three thumbnails each with a 44 × 44 remove button, „1 od 3 fotografija", an optional note and a full-width „Pošalji na pregled" (disabled until a photo is uploaded; offline, disabled with the reason); then the report: description, its photos, address, „Upute do lokacije" (Google Maps in a new tab, with a one-line hint) and „Javna stranica prijave".
- **Invitation** (AuthLayout): a hard-hat tile, the overline „Poziv za terenskog radnika", h1 „<institution> te poziva u terensku ekipu", the city, what a worker may and may not do, the address and expiry; then „Prihvati poziv" when signed in (with „Odjavi se i prijavi drugim nalogom" after an address mismatch), or „Prijavi se" and „Napravi nalog" for a guest, both returning to the link. An invalid link gets a coral mail-warning tile and „Poziv nije važeći".
- **„Terenski rad"** (workspace, hard-hat nav icon): h1 and lead; the tasks with a Segmented filter „Aktivni · Odobreni · Otkazani" (`?prikaz=`), waiting work first; a row opens the report sheet on „Teren". One card per institution: its workers with the date they joined and their active task counts; for its admins also „Ukloni" per worker (behind a confirmation), the open invitations („Pošalji ponovo", „Povuci") and „Dodaj radnika" (Phase 15.3): an ink-50 panel with an h3 and a chips Segmented „Napravi račun · Pošalji pozivnicu" (chips, so the two wrap on a 320 px phone), opening on „Napravi račun". The account form: a muted hint, „Ime i prezime radnika", „E-mail adresa radnika" with its hint, and „Napravi račun" (`user-plus`). When the address already has an account, the error alert is followed by a secondary „Pošalji pozivnicu na ovu adresu" (`mail-plus`), which switches to the invitation with the address filled in and moves the focus to „Pošalji poziv". The invitation form: the address field and „Pošalji poziv" side by side only while the card spans the page; stacked in the 26 rem column from `xl`, VA-46.
- **The temporary password dialog** (Phase 15.3, ADR 030): title „Račun je napravljen" (or „Nova privremena lozinka"), the description names the worker and says the password is shown once; an ink-50 panel with two pairs: „E-mail za prijavu" and „Privremena lozinka" in the monospace font at h3 size, `select-all` so one tap selects it, and a secondary „Kopiraj" (`copy`; hidden where the browser has no clipboard; a toast says „Lozinka je kopirana", or how to copy by hand); then the validity line and one primary „Gotovo". A made account that waits for its first sign-in shows its e-mail and „Čeka prvu prijavu · lozinka vrijedi do …" under the name, or „Privremena lozinka je istekla" in the danger text colour (the words carry the state), and a secondary „Nova lozinka" (`key-round`; the icon alone below `sm`, with an aria-label naming the worker) behind a confirmation.
- **First sign-in** (`/prva-prijava`, AuthLayout): h1 „Izaberi svoju lozinku", the subtitle names the institution that made the account; „Nova lozinka" with the password hint, „Ponovi lozinku", the terms checkbox with links to the terms and the privacy policy, a full-width „Sačuvaj i nastavi", and under it „Nije tvoj račun? Odjavi se". The mismatch and the missing terms show together.
- **„Teren" tab** (the report sheet's last tab; with five tabs the row wraps below about 365 px, four tabs and then „Teren" on its own line, each tab growing to fill its line, VA-47): first the new-task form (worker with their active task count, instructions, due date and time, the „U toku" switch when the lifecycle allows it) or one info line saying why no task can be given now; then „Zadaci za ovu prijavu", newest first. Each task shows its pill, the worker, the due line, the instructions, who gave it and when, the photos and the notes; the active one has the inline review: „Odobri i riješi prijavu" (asks for the public resolution note), „Vrati na doradu" (asks what to redo) and „Otkaži zadatak" (an optional note for staff), each opening a small panel with its own confirm button.


### 12.14 Command centre (`/radni-prostor`, Phase 14.5)

The staff workspace's first screen. One column on phones, the KPI tiles first; from 1280 px a main column and a 24 rem side column.

- **KPI tiles** for the city, as before (Novo danas, Nedodijeljeno, Kasni, Čeka prvi odgovor, Ponovno otvaranje, Mogući duplikati); each opens the queue with the matching filter (Kasni: `?kasni=1&sort=due`, the queue's „Samo kasne" toggle, `aria-pressed`).
- **„Prijave moje institucije"** (plural for several): the institutions' names, two figures (Otvoreno, Kasni on the danger tint when above 0), then one chip per status: the status's map colour as a swatch beside the StatusPill (icon and label) and the count; a chip opens the queue filtered to the institution and that status. Below, the map of those reports (markers and clusters of the public map, §12.2); a marker opens the report sheet, also with Enter or Space. On phones the map sits behind „Prikaži na mapi" / „Sakrij mapu" (a toggle that stays in place, `aria-expanded`), and Leaflet loads only on the first opening.
- **„Moje područje"** (Phase 15.2, in place of the block above for staff with an area, ARCHITECTURE §10.6): a lead naming the area's units, four figures that are links (Ukupno, Otvoreno, Kasni on the danger tint when above 0, Riješeno; two per row on phones, four from 640 px), „Po statusu" with one chip per status, closed ones included (the swatch only for the statuses that have a marker on the map), the line „Otvorene prijave dodijeljene tvojoj instituciji: N" as a link, and the map of the area's open reports behind the same phone toggle. Every figure and chip opens the queue on the area (`?podrucje=moje`, `status=sve` for Ukupno). The city's tiles then link with `?podrucje=grad`.
- **Lists:** „Kasne (moja institucija)" (most overdue first, „kasni N dana"), „Čekaju dodjelu" (oldest first), „Najviši prioritet"; five rows each with „Vidi sve"; side by side from 1536 px. With an area they hold the area: „Kasne (moje područje)", „Čekaju dodjelu (moje područje)", „Najviši prioritet (moje područje)".
- **„Terenski rad"** (when the institutions have workers or tasks): the counts by state as WorkStatePills, then one line per worker with „čeka pregled" first.
- **„Mišljenje građana"**: answers to „Je li riješeno?" of the last 90 days, the share confirming only from 5 answers, „Riješeno" and „Nije riješeno" chips, and the latest comments as plain text, each with a button that opens the report.
- Side column: „Zrak danas" (§12.11, compact) and „Obavještenja na snazi" (§12.12, up to three), each loading lazily and hidden when off.

### 12.15 City overview (`/radni-prostor/grad`, Phase 14.5)

Read-only, for city and municipal leadership (ADR 027) and Super Admins, in the workspace shell. A leader without staff memberships sees no tab row (one tab only); the header names the leader's institution, or „Administracija platforme" for a Super Admin. Since Phase 15.2 staff open it as their last tab, „Uvid" (BarChart3 icon): the same page with the h1 „Uvid" and a lead that sends decisions to the queue; staff of municipal services land on their municipality.

- Overline with the city (Landmark icon), h1 „Pregled grada", a lead that says it is read-only.
- Filters in one row, all in the URL: Grad (only with more than one city; `grad`), Općina („Cijeli grad" and the municipalities, only where the city has them; `opcina`, `sve` for the whole city), and the period Segmented (7 dana, 30 dana, 90 dana, Godina; `period`).
- **„Sada"**: three figures (Otvoreno, Kasni on the danger tint when above 0, Čeka dodjelu), each a labelled group with a one-line hint; one per row below 420 px.
- **„U odabranom periodu"**: Prijavljeno, Riješeno, Prvi odgovor and Rješavanje (medians as durations, with „Medijan od N prijava"), Ponovo otvoreno and Građani potvrdili (percentages with their counts). Below `KPI_MIN_N` the value is „—" with „Premalo podataka (N od potrebnih 5)". Two columns on phones, three from 1024 px, six from 1536 px.
- **„Prijavljeno i riješeno"**: the analytics trend chart (§12.6, the same validated series) with its table toggle; Recharts loads with this card only.
- **„Institucije"**: every institution of the city by name, with the lead „Poredano po nazivu, ne po učinku": a table from 640 px (Otvoreno, Kasni, Riješeno u periodu, Medijan rješavanja or „premalo podataka"), one block per institution below. Names link to the public profile.
- **„Po područjima"** (municipalities, or the chosen municipality's areas, plus „Bez područja" / „Bez mjesne zajednice"): a bar of reports created in the period and both counts in words, with „Prijave po području na mapi". **„Najčešće kategorije"**: up to eight, glyph, name and count.
- Side column: „Inicijative s podrškom institucija" (status and the endorsing institution), „Zrak danas", „Obavještenja na snazi". „Kako računamo" closes the page (the §10.3 definitions in plain words).

### 12.16 Phone notifications (Postavke → „Obavještenja na telefonu", Phase 14.6)

A settings section (`#obavjestenja`, after „Pristupačnost"), rendered only while the server has push keys. A lead paragraph, then the device card (`bg-ink-50`, radius 2xl): „Na ovom uređaju" with a one-line state and a switch on the right, the whole label clickable. Where the switch cannot work the card says why instead, in one sentence: a Safari tab on iPhone or iPad (Home Screen steps), plain http, a browser without push, or a blocked permission (how to allow it). With the device on, a secondary small „Pošalji probno obavještenje" button with the bell icon. Then a fieldset „Šta ti javljamo" (legend in `text-title`): how many devices receive pushes, then one row per kind the person can get, title, a one-line hint and a switch, in an `ink-50` list with dividers. Results come as toasts. The kind switches change at once and roll back on error; the device switch is busy until the browser and the server agree.

The notification itself: the title (at most 120 characters) and one line of text (300), the app icon, `lang="bs"`. Messages about one report or task share a tag, so a newer one replaces an older one and alerts again.

### 12.8 Onboarding (`/` for guests, `/o-platformi` for everyone)

The first screen for guests (owner's brief): how the app works in four illustrated steps, then „Započni" or „Prijavi se". It sits outside the app shell, on the vivid aurora.

| Mobile (390) | Desktop (1440) |
|---|---|
| Logo · stage: the step illustration (7:8 frame, radius 32 px, `shadow-xl`), swipeable · eyebrow „Kako funkcioniše" · the current step's title (h1 style) and text · progress segments + pause button · „Započni" (primary, lg) and „Prijavi se" (secondary, lg), stacked · „Nemaš račun? Registruj se" | Two columns. Copy on the left: eyebrow, the `display-xl` headline „Bolji grad počinje **od tebe.**" (accent in `.text-gradient`), lead, all four steps as a list (the active one is a `.surface-card` with its text and a numbered gradient badge), progress, buttons side by side. The stage on the right, larger. |

Steps (illustrations drawn in code, untagged since 2026-12-05):

1. „Uslikaj problem": a camera viewfinder framing a pothole; the shutter pulses and the flash fires.
2. „Označi tačnu lokaciju": a stylised map; the pin drops on the spot and an address chip slides up.
3. „Pošalji i prati status": the report's timeline lights up (Zaprimljeno → Proslijeđeno službi → U radu → Riješeno).
4. „Zajedno do rješenja": neighbours' avatars pop in, the support count rolls up, and a „Riješeno!" pill lands with confetti.

Behaviour:

- Steps auto-advance every 5.6 s while the active segment fills; hovering the carousel pauses the timer. A glass pause/play button (`aria-pressed`, „Pauziraj prikaz" / „Nastavi prikaz") stops it and freezes every animation on the page (WCAG 2.2.2).
- Segments are buttons („Prikaži korak n", `aria-current="step"`). Swiping more than 40 px on the stage is an extra, never the only way.
- Carousel semantics: `aria-roledescription="carousel"`; the visible step is a group labelled „Korak n od 4"; step changes are announced politely only while the carousel is not auto-playing.
- Reduced motion (OS or in-app): no autoplay and no pause button; steps change only on request; the visuals are static.
- „Započni" → the city home (the last city on this device) or the city picker. „Prijavi se" → `/prijavi-se`. Signed-in users never see this page at `/`: they are redirected to their city home, with a splash (vivid aurora, pulsing mark) while the session loads.
- Phones show only the current step's copy. The visible `h1` appears from 1024 px; on phones a visually hidden `h1` keeps the heading structure.

---

## 13. Accessibility rules (WCAG 2.2 AA)

| Criterion | Our rule |
|---|---|
| 1.4.3 / 1.4.11 Contrast | Text ≥ 4.5:1 (≥ 3:1 for large text); UI parts, focus indicators and graphics ≥ 3:1. The bright palette originals and the decorative gradients never carry text (§2.1). Verified pairs in §2.1; an automated check over the token file is still to be added. |
| 1.4.1 Use of colour | Status uses icon + label + shape. Charts use direct labels or patterns. Errors use an icon + text. |
| 1.4.10 Reflow | No horizontal page scroll at 320 px. Bounded scrollable regions (tables, chip rows) are deliberate and labelled. |
| 2.1.1 Keyboard | Everything is operable by keyboard, including map markers, the sheet, the gallery, the before/after slider and the onboarding steps |
| 2.2.2 Pause, stop, hide | Auto-advancing content (the onboarding) has a pause button. Ambient motion (the aurora) stops with the OS setting or the in-app „Smanji animacije" switch; the onboarding's pause button freezes it too (§8.2). |
| 2.4.7 / 2.4.11 Focus visible, not obscured | A 2 px `--ring` outline (Brand 500: 3.72:1 on white, 3.39:1 on canvas) with a 2 px offset. Custom focus rings must also reach ≥ 3:1 against adjacent colours. `scroll-padding` follows `--app-header-h` and `--app-bottomnav-h`, so focused items are never hidden under the header or the pill nav. |
| 2.5.7 Dragging | The sheet, the slider, the map and the onboarding swipe all have button alternatives |
| 2.5.8 Target size | Key controls ≥ 44 × 44 (buttons 48 px, nav items 60 × 52, header icon buttons 44). Secondary icon buttons may be 36–40 px. Absolute minimum 24 × 24 with spacing. |
| 3.2.6 Consistent help | „Pomoć i kontakt" in the same place (footer + account menu) |
| 3.3.1 / 3.3.3 Errors | Inline and summary, with a suggestion |
| 3.3.7 Redundant entry | The wizard and edit flows carry data forward. City and location are prefilled from context. |
| 3.3.8 Accessible authentication | No cognitive tests or CAPTCHA puzzles. Paste and password managers allowed. Show/hide password. |
| 4.1.3 Status messages | `aria-live` for toasts, vote counts, upload progress, filter result counts and onboarding step changes (when not auto-playing) |
| Language | `<html lang="bs">`. Content from Cyrillic sources is marked `lang="sr-Cyrl"`. |
| Landmarks | Skip link, `header`, `nav` (labelled), `main`, `aside`, `footer`, one `h1` per page, ordered headings |
| Maps and charts | The list view is the map alternative. Data tables back the charts; chart tooltips are never the only way to read a value. Descriptive summaries. |
| Media | Alt text from the user, or generated as „Fotografija prijave: {kategorija}, {adresa}" |

---

## 14. Token implementation (Tailwind v4)

```css
/* apps/web/src/styles/index.css (excerpt) */
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@fontsource-variable/inter/standard.css";

@theme static {
  --color-*: initial; /* stock palette reset: only our ramps exist */
  --color-brand-500: #a163f7;  --color-brand-600: #8848da;  --color-brand-700: #6f33b7;  /* … 50–950 */
  --color-iris-400: #6f88fc;   --color-aqua-300: #45e3ff;   --color-coral-400: #ff7582;
  --color-cream-100: #fffef2;  --color-ink-600: #596475;    --color-ink-900: #182232;  --color-canvas: #f3f4f9;

  --color-status-resolved: var(--color-green-500);
  --color-status-resolved-fg: var(--color-green-700);
  --color-status-resolved-tint: var(--color-green-100);
  /* … all nine statuses, feedback, eight category families … */
}

@theme {
  --font-sans: -apple-system, BlinkMacSystemFont, "Inter Variable", "Inter", ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif;
  --text-kpi: clamp(2.25rem, 1.85rem + 1.4vw, 3.25rem);
  --text-kpi--font-weight: 800;
  --radius-lg: 18px;  --radius-2xl: 28px;
  --shadow-card: 0 1px 1px rgb(24 34 50 / 0.03), 0 8px 24px -10px rgb(24 34 50 / 0.1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --animate-aurora: aurora-spin 48s linear infinite;
  --breakpoint-3xl: 120rem;
}

@theme inline {
  --color-primary: var(--primary);
  --color-muted-foreground: var(--muted-foreground);
  /* … shadcn-compatible semantic names … */
}

:root {
  --background: var(--color-canvas);
  --primary: var(--color-brand-600);
  --muted-foreground: var(--color-ink-600);
  --input: #858e9d;
  --ring: var(--color-brand-500);
  --gradient-cta: linear-gradient(135deg, var(--color-brand-600) 0%, var(--color-iris-600) 100%);
}
```

- Layers: `@theme static` holds the primitives (always emitted, so `var(--color-…)` also works in inline styles and SVG); `@theme` holds the type ramp, radii, shadows, easings and animations; `@theme inline` + `:root` hold the semantic tokens under shadcn's names (`--background`, `--foreground`, `--primary`, `--ring`, `--radius`, …), so generated components inherit the identity.
- Components use semantic tokens where one exists (`bg-background`, `bg-surface`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `status-*`, `cat-*`) and palette steps otherwise (`text-ink-700`, `bg-brand-50`). The reset palette makes off-palette utilities impossible. No raw hex in TSX (not yet enforced by a lint rule).
- Component classes `.glass` and `.surface-card` (§6); utilities `.text-gradient`, `.tabular`, `.pb-safe` / `.pt-safe`, `.reveal-delayed` (spinner after 300 ms).
- Layout metrics `--app-header-h` (60 → 72 px) and `--app-bottomnav-h` (80 px + safe area on phones, 0 on desktop) drive `scroll-padding` and the space reserved for the pill nav.
- One CSS block handles reduced motion for both `prefers-reduced-motion` and `html[data-motion="reduced"]` (§7).
- Dark mode is **P2**. `@custom-variant dark` is declared and semantic tokens make it a `:root` override, but maps, charts, glass and the aurora need their own dark variants and QA.

---

## 15. Visual audit rubric (anti-generic checklist)

Used at every visual QA gate (`TESTING.md` §8). Any "yes" is a defect to fix.

1. Does any screen still show shadcn defaults (neutral greys, `text-sm` controls, 32 px tabs, a uniform radius, the default focus ring, unstyled toasts), or lack the v2 signatures (capsule buttons with a lip, white cards on the canvas, bold type)?
2. Are there grids of identical cards where a list, table or editorial layout would read better (spec §21), or cards nested inside cards?
3. Any gradient that is not a palette token (`--gradient-cta`, `--gradient-brand`, `--gradient-sunset`), any hue-rotated or off-palette colour, text on a bright original or a decorative gradient, or a stock illustration?
4. Glass outside floating chrome: glass content cards, glass on glass, or text on glass that fails over dark content behind it?
5. Decoration where it does not add delight: any 3D shape or spinning object like the removed pin, ring or cube (ADR 022), the vivid aurora on task screens (forms, wizard, map, lists, detail, workspace use the soft one), or decoration competing with the primary action?
6. Any emoji used as icons, mixed icon stroke weights within one component, or unlabeled icon buttons?
7. Any Lorem ipsum, English strings in the Bosnian UI, Title Case, or inconsistent terminology (glossary §1.3)?
8. Any fabricated numbers, placeholder charts, a dead button or fake interaction (spec §37), or an illustration that could pass for real data (real-looking names, counts or places)?
9. Weak hierarchy: more than one primary button per region, KPI cards without one dominant number, headings that don't scan, everything centred, or a screen whose purpose isn't clear to a first-time visitor within ~5 seconds (spec §21)?
10. Text below 4.5:1, focus rings or control borders below 3:1, text under 12 px outside the nav-label exception (§3), or lines longer than about 80 characters?
11. Rainbow overload: badges or pills everywhere, category and status colours competing, bright accents used for text?
12. Desktop emptiness or stretching at 1440 and 1920 (thin columns lost in space, stretched paragraphs)?
13. Layout shift on load, spinners instead of skeletons, or missing empty and error states?
14. Default Leaflet blue markers or popups, or a map without attribution?
15. Horizontal overflow at 320 or 390 px, key touch targets under 44 px, or the pill nav, header or sticky bars covering focused content, the last list item or form fields above the keyboard?
16. Motion that delays interaction, ignores reduced motion (OS or in-app), auto-advances without a pause control, or exists without purpose?
