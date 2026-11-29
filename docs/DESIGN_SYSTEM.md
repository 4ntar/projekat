# MojGrad.ba — Design System

Status: **proposed** (2026-11-29). This document defines the visual identity, tokens, components, patterns and the audit rubric that keeps the product from looking generic. Implementation: Tailwind CSS v4 `@theme` tokens + shadcn/ui source (Radix primitives), restyled. Nothing ships in shadcn's default look.

---

## 1. Brand

### 1.1 Concept: "Most" (the bridge)

MojGrad.ba is a **bridge between residents and the people who look after the city**. Bridges are among the few symbols shared across all of Bosnia and Herzegovina: Stari most in Mostar, Arslanagića most in Trebinje, Latinska ćuprija in Sarajevo, the Una crossings in Bihać. They stand for connection and patient craft, and they belong to no single group.

The identity uses this idea sparingly and functionally:

| Where | How |
|---|---|
| Logo mark | A single arch stroke with a dot at the keystone: a pin resting on a bridge |
| Bottom navigation | The central "Prijavi" button sits in a shallow arch-shaped notch, which makes the primary action unmistakable |
| Success moment | After submitting a report, the arch draws itself and the dot settles: "Prijava je poslana". A static icon replaces it under reduced motion. |
| Warm surfaces | **Tenelija sand**, the limestone of Stari most, warms "positive impact" sections and institution headers. It is the only accent beyond the greens. |
| Empty media | A faint topographic contour motif (BiH's valleys and hills) fills slots where a report has no photo. It is used only here, on auth pages and on the 404 page. |

Personality: **trustworthy, calm, warm, local, competent**. It is not a complaints board, a government form or a startup toy.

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
| Report a problem (verb / CTA) | „Prijavi problem", nav: „Prijavi" | — |
| A report (noun) | „prijava" (context makes it a problem report) | „tiket", „slučaj" |
| Sign in / sign up / sign out | „Prijavi se" / „Registruj se" / „Odjavi se" | „Prijava" as a heading for login |
| Account | „Nalog" | „Profil" for settings (Profil is the public face) |
| Upvote / downvote | „Podržavam" / „Nije prioritet" | „Like / dislike", „Lažno" |
| Follow / save | „Prati" / „Sačuvaj" | — |
| Official response | „Službeni odgovor" | — |
| Staff workspace | „Radni prostor" | „Admin panel" (that is the Super Admin's area) |
| Simulated institution | badge „Simulacija" | — |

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

The hero headline template is `hero.title` with an `{{cityAcc}}` interpolation plus a gender-selected adjective (`ljepši/ljepšu/ljepše`), covered by unit tests.

### 1.5 Logo

- **Wordmark:** `mojgrad` in Manrope ExtraBold (800), tracking −0.02em, Forest 900. `.ba` in Green 600 at weight 700.
- **Mark:** an arch stroke (2.25 px at 24 px size, round caps) over a short baseline, with a 4 px dot at the keystone. Green 600 on light, white on Forest.
- **App icon / favicon:** Forest 900 rounded square (radius 22%), white arch, Green 300 dot. Maskable variant with a safe zone for the PWA.
- Clear space = the dot diameter × 2. Minimum mark size 16 px.

---

## 2. Colour

### 2.1 Primitive palette

The spec's colours are the anchors (spec §21). Ramps are derived and contrast-checked.

| Ramp | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 |
|---|---|---|---|---|---|---|---|---|---|---|
| **Green** (brand) | #EEF7F3 | #D6EDE3 | #ADD9C7 | #7DC0A6 | #4A9F82 | #2A8467 | **#176B53** | #125A46 | #0E4C3D | **#103F35** (Dark forest) |
| **Moss neutral** | #F6F8F7 (Background) | #EEF2F0 | #E3E9E6 | #D3DCD8 | #B6C2BD | #8E9C96 | #6E7D77 | **#5B6B65** | #3E4D47 | **#172521** (Text) |
| **Tenelija sand** | #FAF7F1 | #F3EDE1 | #E6DCC8 | #D2C4A6 | — | — | — | #6B5B3E | — | — |

Surface: `#FFFFFF`.

Secondary text was moved from the spec's **#64746E → #5B6B65** so it holds ≥ 5:1 on both the background (5.27:1) and white (5.62:1). The original measured 4.59:1 on the background, too close to the AA limit once tinted surfaces are involved.

### 2.2 Semantic tokens

| Token | Value | Use |
|---|---|---|
| `--color-bg` | Moss 50 `#F6F8F7` | App background |
| `--color-surface` | `#FFFFFF` | Cards, sheets, inputs |
| `--color-surface-muted` | Moss 100 `#EEF2F0` | Secondary panels, table headers |
| `--color-surface-warm` | Sand 100 `#F3EDE1` | Positive impact, institution headers |
| `--color-surface-inverse` | Green 900 `#103F35` | Workspace sidebar, footer |
| `--color-text` | `#172521` | Primary text (15.6:1 on white) |
| `--color-text-muted` | `#5B6B65` | Secondary text |
| `--color-text-inverse` | `#FFFFFF` | On inverse surfaces |
| `--color-border` | Moss 300 `#D3DCD8` | Inputs, dividers |
| `--color-border-subtle` | Moss 200 `#E3E9E6` | Card hairlines |
| `--color-primary` | `#176B53` | Primary buttons, links, selected states (6.43:1 on white) |
| `--color-primary-hover` / `-active` | `#125A46` / `#0E4C3D` | |
| `--color-primary-subtle` | `#EEF7F3` | Selected rows, subtle highlights |
| `--color-focus` | `#176B53` ring + 2 px white offset (on dark surfaces: Green 300) | Focus indicators |
| `--color-info` | `#2563EB` | Informational (5.17:1) |
| `--color-success` | fill `#16865C` / text `#127A52` | Positive feedback (text 5.34:1) |
| `--color-warning` | fill `#D97706` / text `#9A5B07` | Fill only with dark text. Warning text uses the darker shade (5.42:1). |
| `--color-danger` | `#DC2626` / text `#B91C1C` | Errors, destructive actions |

### 2.3 Status palette (status is never colour alone)

Every status has an **icon, a label and a colour**. Markers also differ by badge shape. Text tokens pass ≥ 4.5:1 on white and on their tint. Solid fills pass ≥ 3:1 against white glyphs (WCAG 1.4.11).

| Status | Label (bs) | Lucide icon | Solid (marker) | Text | Tint | Marker badge |
|---|---|---|---|---|---|---|
| SUBMITTED | Zaprimljeno | `inbox` | #6B7A74 | #55635E | #EFF2F0 | none |
| UNDER_REVIEW | U razmatranju | `scan-search` | #2F6FB0 | #245C95 | #EAF2FA | small ring |
| VERIFIED | Potvrđeno | `badge-check` | #6E4FA8 | #5B3F92 | #F2EEF9 | check-dot |
| PLANNED | Planirano | `calendar-clock` | #13798A | #0F6574 | #E6F4F6 | clock tick |
| IN_PROGRESS | Radovi u toku | `construction` | #C77A12 | #9A5B07 | #FDF3E3 | half-filled ring |
| RESOLVED | Riješeno | `circle-check` | #1E8A5A | #17714A | #E8F5EE | check badge |
| REJECTED | Odbijeno | `circle-x` | #C23A2B | #A12F22 | #FBECEA | slash |
| DUPLICATE | Duplikat | `copy` | #7A8480 | #5E6864 | #F0F2F1 | link glyph |
| REOPENED | Ponovo otvoreno | `rotate-ccw` | #D0602A | #A84A1D | #FCEFE7 | return arrow |

These are tuned, slightly earthy hues rather than stock framework colours, so they sit with the forest-green brand. A CI contrast test (Phase 1) computes every pair from the token file.

### 2.4 Data visualisation palette

- **Categorical** (up to 8 series): Green 600, River `#2F6FB0`, Plum `#6E4FA8`, Una `#13798A`, Amber `#C77A12`, Brick `#C23A2B`, Olive `#5E7A2E`, Moss 600. Every chart also uses direct labels or patterns, so colour is never the only key.
- **Sequential** (density grid): Green 50 → Green 900 in 6 steps, with a legend and numeric labels.
- **Created vs resolved**: Moss 700 (created) vs Green 600 (resolved), with distinct dash styles.

---

## 3. Typography

| Role | Family | Notes |
|---|---|---|
| Display and headings | **Manrope Variable** (700–800) | Distinctive geometric warmth. Full Latin Extended (č ć ž š đ) and Cyrillic. |
| UI and body | **Inter Variable** (400–600) | Superb small-size legibility, `tnum` for statistics, Latin Extended + Cyrillic |
| Monospace (refs, codes) | system `ui-monospace` stack | `#10042`, request IDs |

Fonts are self-hosted through Fontsource, split by `unicode-range` (latin, latin-ext, cyrillic load only when used), with `font-display: swap`. Only the Inter latin + latin-ext files are preloaded.

| Token | Size (mobile → desktop) | Line height | Tracking | Weight / family |
|---|---|---|---|---|
| `display-xl` | 36 → 56 px (`clamp`) | 1.05 | −0.02em | Manrope 800 (hero) |
| `display` | 30 → 44 px | 1.10 | −0.02em | Manrope 800 |
| `h1` | 26 → 36 px | 1.15 | −0.015em | Manrope 700 |
| `h2` | 22 → 28 px | 1.20 | −0.01em | Manrope 700 |
| `h3` | 18 → 20 px | 1.30 | −0.005em | Manrope 700 |
| `title` | 17 px | 1.35 | 0 | Inter 600 (card titles) |
| `body-lg` | 18 px | 1.55 | 0 | Inter 400 |
| `body` | 16 px | 1.50 | 0 | Inter 400 |
| `body-sm` | 14 px | 1.45 | 0 | Inter 400 |
| `caption` | 13 px | 1.40 | 0.005em | Inter 500 |
| `overline` | 12 px | 1.35 | 0.06em, uppercase | Inter 600 (sparingly) |
| `kpi` | 32 → 40 px | 1.0 | −0.02em | Manrope 800, `tabular-nums` |

Rules: inputs are ≥ 16 px (prevents the iOS zoom). Minimum text is 12 px. Reading measure is ≤ 72ch. Numbers in tables and KPIs use `tabular-nums` and are right-aligned in tables.

---

## 4. Categories

### 4.1 Visual identity

Each category has a **glyph** (24 px grid, Lucide-compatible stroke) shown in a **tinted tile** using its family colour. Category colour appears only in tiles, chips and pickers. Map markers use **status** colour, so the two meanings never compete.

### 4.2 Families and categories (17)

| Family | Tile tint / ink | Category (spec §9) | Glyph | Default severity | Safety hint |
|---|---|---|---|---|---|
| Ceste i saobraćaj | #EAF0F5 / #3F5F7A | Oštećenja cesta | custom `road-crack` | MEDIUM | — |
| | | Udarne rupe | custom `pothole` | MEDIUM | Deep hole on a carriageway: warn drivers, call the responsible service |
| | | Oštećeni trotoari | custom `sidewalk` | MEDIUM | — |
| | | Oštećena autobuska stajališta | custom `bus-stop` | LOW | — |
| | | Problemi sa saobraćajnom signalizacijom | Lucide `traffic-cone` | HIGH | Traffic light out at a junction: call police (122) |
| Javna rasvjeta | #F7F1E1 / #8A6A12 | Pokvarena javna rasvjeta | custom `streetlight` | MEDIUM | Exposed cables: keep away, call the service |
| Otpad i čistoća | #EEF3E6 / #5E7A2E | Divlje deponije | custom `dump-pile` | MEDIUM | — |
| | | Neodvezen otpad | custom `bin-full` | LOW | — |
| Voda i kanalizacija | #E8F1F8 / #2C6E9E | Problemi s vodovodom | Lucide `droplets` | HIGH | Burst pipe: call the water utility's on-call line |
| | | Problemi s kanalizacijom | custom `manhole` | MEDIUM | An open manhole is dangerous: mark it, call on-call service |
| Javni prostori i zelenilo | #E9F3EC / #3E7D4F | Oštećena dječija igrališta | custom `swing` | MEDIUM | Equipment that can injure children: warn others |
| | | Zapuštene zelene površine | Lucide `trees` | LOW | — |
| | | Oštećene javne klupe | custom `bench` | LOW | — |
| | | Oštećenja javnih objekata | Lucide `landmark` | MEDIUM | — |
| Pristupačnost | #F0ECF7 / #6A4FA0 | Nepristupačnost osobama s invaliditetom | Lucide `accessibility` | MEDIUM | — |
| Okoliš | #F6EDE6 / #9C5A2E | Buka i zagađenje | custom `noise-wave` | MEDIUM | — |
| Ostalo | #EEF2F0 / #5B6B65 | Ostali komunalni problemi | Lucide `circle-ellipsis` | LOW | — |

The picker groups categories by family, offers a search field, and shows a one-line "kada odabrati" hint per card. It ends with: „Nisi siguran/na? Odaberi najbliže — službe mogu promijeniti kategoriju." Safety hints come from the database (`categories.safety_hint`) and show as an inline notice in step 2 when relevant. Emergency numbers must be verified before launch (ARCHITECTURE G-22).

---

## 5. Space, layout, breakpoints

| Token | Values |
|---|---|
| Spacing scale (4 px base) | 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 |
| Page gutters | 16 px (< 768), 24 px (768–1279), 32 px (≥ 1280) |
| Content max width | 1200 px (app pages), 720 px (text pages / forms), full-bleed (map) |
| Grid | 4 columns (mobile), 8 (tablet), 12 (desktop); gap 16 / 24 |
| App shell | Desktop sidebar 248 px (collapsible rail 72 px). Header 64 px. Mobile top bar 56 px. Bottom nav 64 px + `env(safe-area-inset-bottom)`. |
| Map split view | List panel 400 px (lg) / 440 px (≥ 1536). Map fills the rest. |

| Breakpoint | Min width | Layout behaviour |
|---|---|---|
| base | 0 | Single column, bottom navigation, sheets |
| `sm` | 640 | Two-column card grids where useful |
| `md` | 768 | Bottom nav stays. Sheets become centred dialogs for forms. |
| `lg` | 1024 | **Sidebar navigation replaces the bottom nav.** Map split view. Two-column detail pages. |
| `xl` | 1280 | Three-column editorial sections, wider tables |
| `2xl` | 1536 | Wider map list, KPI rows of 5–6 |
| `3xl` | 1920 | Content capped and centred. The map gains width. No stretched text. |

Visual QA always covers **390, 768, 1440 and 1920 px**, plus 320 px for overflow checks (`TESTING.md` §8).

---

## 6. Shape, elevation, layering

| Token | Value | Use |
|---|---|---|
| `radius-xs` | 4 px | Inner tags, progress segments |
| `radius-sm` | 6 px | Inputs, small buttons, chips |
| `radius-md` | 8 px | Buttons, menus |
| `radius-lg` | 12 px | Cards, media |
| `radius-xl` | 16 px | Dialogs, desktop sheets, hero media |
| `radius-2xl` | 24 px | Bottom-sheet top corners only |
| `radius-full` | 9999 px | Avatars, the FAB, status pills |

Shadows are tinted with Forest (not neutral black), so they feel warmer:

| Token | Value | Use |
|---|---|---|
| `shadow-xs` | `0 1px 2px rgb(16 63 53 / .06)` | Inputs |
| `shadow-sm` | `0 1px 3px rgb(16 63 53 / .08), 0 1px 2px rgb(16 63 53 / .04)` | Sticky bars on scroll |
| `shadow-md` | `0 6px 16px -4px rgb(16 63 53 / .12), 0 2px 4px -2px rgb(16 63 53 / .06)` | Card hover (pointer devices), map controls |
| `shadow-lg` | `0 16px 36px -8px rgb(16 63 53 / .18)` | Popovers, dropdowns |
| `shadow-xl` | `0 28px 64px -16px rgb(16 63 53 / .24)` | Dialogs, bottom sheets |

Cards are **flat with a hairline border** by default. Elevation signals interaction or layering, not decoration.

Z-index scale: `base 0 · raised 10 · sticky 20 · header 30 · bottom-nav 40 · overlay 50 · sheet 60 · popover 70 · toast 80 · tooltip 90`. The Leaflet container gets `isolation: isolate`, so its internal z-indices (up to ~1000) never leak above app overlays.

---

## 7. Motion

| Token | Value | Use |
|---|---|---|
| `duration-instant` | 80 ms | Press feedback |
| `duration-fast` | 140 ms | Hover, toggles, fades |
| `duration-base` | 200 ms | Tabs, dropdowns, chips |
| `duration-moderate` | 280 ms | Progress, list re-order |
| `duration-slow` | 360 ms | Dialogs, page-level transitions |
| `duration-deliberate` | 520 ms | Success animation only |
| `ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entering |
| `ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exiting |
| `ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Moving |
| `spring-sheet` | `{ stiffness: 420, damping: 42 }` | Bottom sheet snap |
| `spring-pop` | `{ stiffness: 600, damping: 30 }` | Vote icon pop |

| Interaction | Motion |
|---|---|
| Page change | Content fades in (140 ms) with an 8 px rise. **No exit animation**, so navigation never waits. |
| Buttons | `scale(.98)` on press (80 ms). Spinner only after 300 ms of pending (avoids flashes). |
| Vote | The icon pops. The count rolls up or down (200 ms). The capsule fill transitions. The count change is announced in an `aria-live` region. |
| Bottom sheet | Spring snap with velocity-aware snapping (peek / half / full). Buttons do the same without dragging. |
| Filters | Chips animate layout (200 ms). List items fade in with a 20 ms stagger (max 8). |
| Wizard | Progress segments fill (280 ms). Steps cross-fade with a 12 px slide. |
| Success | The bridge arch draws (stroke-dashoffset) and the dot settles (520 ms) |
| Skeletons | Low-contrast pulse (1.6 s). Static under reduced motion. |
| Card hover | `translateY(-1px)` + `shadow-md` (140 ms), `@media (hover: hover)` only |
| Gallery | Thumbnail → lightbox shared-layout zoom. Swipe on touch, arrows on keyboard. |

`<MotionConfig reducedMotion="user">` plus a CSS `prefers-reduced-motion` block: transforms are removed, and opacity fades are kept at ≤ 120 ms or removed. Motion is loaded as `LazyMotion` with `domAnimation` features to keep the bundle small.

---

## 8. Imagery

- **City covers:** real photographs that are the owner's own or properly licensed (CC0 / CC BY / CC BY-SA). Attribution is stored in `cover_attribution` and shown as a small "Foto: autor · licenca" link on the hero. The only treatment is a bottom gradient for text legibility (functional). No colour filters, no stock look.
- **Report photos:** 4:3 crop in cards, original ratio in the lightbox. LQIP blur-up from the stored 16 px placeholder. Responsive `srcset` (400/800/1600 WebP).
- **No photo:** the category media placeholder (category tint, large glyph, faint contour lines). Honest, consistent, and never a grey box.
- **Illustrative photos** in demo data are always labelled „Ilustrativna fotografija".
- **No generic stock illustrations.** Empty states use glyph compositions built from our icon set.

---

## 9. Iconography

- **Lucide 1.x** for UI icons. Stroke **1.75** (set globally), sizes 16 / 20 / 24. Icon-only buttons always have an accessible name.
- **Custom category glyphs** (`road-crack`, `pothole`, `sidewalk`, `bus-stop`, `streetlight`, `dump-pile`, `bin-full`, `manhole`, `swing`, `bench`, `noise-wave`) are drawn on Lucide's 24 × 24 grid with 1.75 stroke, round caps and joins, and 2 px padding. They live in `components/brand/glyphs` as React components with the same props as Lucide icons. Designed in Phase 1 and reviewed at 16, 24 and 40 px.
- No emoji as icons.

---

## 10. Components

### 10.1 Primitives (shadcn source, Radix behaviour, our tokens)

Button · IconButton · Input · Textarea (autosize) · Select · Checkbox · RadioGroup · Switch · Tabs · SegmentedControl (custom) · Dialog · AlertDialog · Sheet (desktop side panel) · DropdownMenu · Popover · Tooltip (desktop enhancement only, never the sole carrier of information) · Toast (sonner) · Avatar · Badge · Chip · Progress · Skeleton · Separator · Accordion · Table · Pagination · Breadcrumbs.

**Button spec:**

| Variant | Use | Style |
|---|---|---|
| `primary` | One per view region (submit, "Prijavi problem") | Green 600 fill, white text, hover Green 700 |
| `secondary` | Alternative actions | White, Moss 300 border, Text colour |
| `tertiary` | Low-emphasis actions | Text-only with hover tint |
| `danger` | Destructive actions (always behind a confirm) | Red 600 fill |
| `inverse` | On Forest surfaces | White fill, Forest text |

Sizes: `sm` 36 px (dense desktop tables only), `md` **44 px** (default), `lg` 52 px (mobile sticky actions). Icon buttons are 44 × 44. Loading: an inline spinner, the label kept for width stability, `aria-busy`.

**Every interactive component specifies** its states: default · hover · focus-visible · active · disabled (with an explanation where possible) · loading · error · selected.

### 10.2 Signature components

| Component | Anatomy and behaviour |
|---|---|
| **AppHeader** | Mobile: mark, city pill (opens CitySwitcher), search icon, bell with unread badge. Desktop: search field (current city), "Prijavi problem" button, bell, avatar menu. |
| **BottomNav** | Početna · Mapa · **Prijavi** (centre FAB in the arch notch, raised, labelled) · Aktivnosti (badge) · Profil. Hidden on `/prijavi` and in the workspace. Labels always visible. |
| **Sidebar** | City switcher on top, primary nav (Početna, Mapa, Prijave, Riješeno, Analitika, Vijesti, Institucije, Inicijative P2), secondary nav (Aktivnosti, Profil, Postavke), staff entry „Radni prostor", user card at the bottom |
| **CitySwitcher** | Popover/sheet listing cities with a thumbnail and the active count, keyboard navigable. Choice persists to the profile (signed in) or local storage (guest). |
| **StatusPill** | Icon + label, tint or solid, sm/md. Never colour-only. |
| **CategoryGlyph** | Tinted tile + glyph, 24/32/40/56 px, with an accessible label when standalone |
| **ReportCard: Feed** | 4:3 photo (or placeholder) with the StatusPill overlay top-left · title (2 lines) · meta: category · address (MZ) · relative time · footer: SupportCapsule, comment count, follow and save icon buttons. The whole card is a link. Inner buttons stop propagation and have their own names. |
| **ReportCard: Row** | 72 px thumb · title · meta · status. A selected state shows a left accent bar (map list, desktop lists). |
| **ReportCard: MapPreview** | Shown in the bottom sheet or the desktop map panel: photo, title, category, address, status, support, date, „Detalji" button |
| **ReportCard: Resolved** | Before/after thumbnails, "Riješeno za 12 dana", institution chip, on a warm surface. Used in „Uspješno riješeni problemi". |
| **SupportCapsule / VoteControl** | `▲ Podržavam` (count) `▼`. Two toggle buttons with `aria-pressed`. The net count sits in a live region. An explainer popover says "Glas izražava prioritet, ne potvrđuje tačnost". Disabled with a reason for authors, guests (opens the sign-in prompt) and closed reports. |
| **Timeline** | A vertical "journey". Nodes use status icons. The connector fills up to the current status. Entries: status change (institution chip, reason, evidence thumbnails), official response (highlighted card with the institution seal), citizen feedback, reopen. Future steps are faint ("Sljedeće: Planirano"). |
| **OfficialResponse** | Sand-tinted card, institution logo and name, a "Službeni odgovor" label with a verified or **Simulacija** badge, optional officer name and title |
| **InstitutionHeader** | Logo, name, type, badge, jurisdiction chips, call/e-mail actions, KPI tiles (with N) |
| **KpiTile** | Label · large tabular number · delta with an arrow and text (never colour alone) · ⓘ methodology popover · optional 7-day sparkline |
| **ChartCard** | Title, one-sentence takeaway, chart, „Prikaži kao tabelu" toggle, empty and insufficient-data states |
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
| **EmptyState / ErrorState** | Glyph composition, title, guidance, one primary action. ErrorState adds retry and a collapsible request ID. |
| **DemoBanner / SimulationBadge** | A slim, persistent, dismissible-per-session banner in demo mode. A badge on simulated institutions and official content. |
| **OfflineBanner** | „Nema veze — neke radnje nisu dostupne". Drafts show „Nije poslano". |
| **ConfirmDialog** | States the consequence („Prijava će biti označena kao riješena i svi pratioci će dobiti obavijest"). Destructive confirmations use the danger variant. Account deletion requires typing „OBRIŠI". |
| **DataTable** (workspace) | Sticky header, sortable columns (server-side), right-aligned numbers, row hover and selection, density toggle, empty and loading rows, keyboard row navigation |

---

## 11. Patterns

| Pattern | Rule |
|---|---|
| Loading | Skeletons shaped like the final content for lists, cards and detail pages. Inline spinners only for button-level actions. Never a full-page spinner after the first paint. |
| Empty | Explain why, what it means, and offer one useful action (e.g. „Promijeni filtere" / „Prijavi problem") |
| Error | Plain-language message, retry, keep the user's input. Field errors inline plus an error summary on submit. |
| Confirmation | Required for destructive actions, status changes that notify people, role and membership changes, and moderation actions |
| Success | Toast for small actions (saved, followed). A dedicated success screen for report submission, with the reference number and „Prati status". |
| Forms | Visible labels, helper text, inline validation on blur, no placeholder-only fields, autofill attributes, correct `inputmode`/`type` |
| Navigation | One primary action per screen. Back behaviour preserves scroll and filters (React Router scroll restoration + URL state). |
| Permissions | Ask for location or camera **in context**, after a short explainer, never on page load. Handle denial gracefully (manual map selection). |
| Truncation | Two-line titles with the full text available (detail page / `title` attribute where appropriate) |
| Tables vs cards | Workspace: tables. Citizen app: lists and cards. Analytics: chart plus table. |

---

## 12. Page blueprints

### 12.1 City home (`/:city`)

| Mobile (390) | Desktop (1440) |
|---|---|
| 1. Header · 2. Hero photo (16:10, ≤ 300 px), „Zajedno za ljepše Sarajevo.", subtitle, primary + secondary CTA, photo credit · 3. City pulse 2 × 2 (Aktivni, U rješavanju, Riješeni ovaj mjesec, Inicijative*) · 4. „U tvojoj blizini" (with permission) or „Najnovije u Sarajevu", 3 rows + „Pogledaj sve" · 5. „Prioriteti zajednice" (top 3 by support) · 6. Map preview (lazy, 16:9) · 7. „Pozitivne promjene" (warm surface, resolved cards) · 8. Vijesti (3) · 9. Inicijative* · 10. Footer (about, contact, privacy, terms, sources, map attribution) | Sidebar + content. Hero as a split layout (headline left, photo right, 420 px tall). Pulse as 4 tiles in one row. Nearby and priorities in two columns. Wide map preview with a legend. Resolved as a 3-column grid. News and initiatives side by side. |

\* only when the initiatives module is enabled. Never shown as 0 or a placeholder.

### 12.2 Map (`/:city/mapa`)

- Mobile: full-bleed map below the top bar, a „Filteri" button with an active-count badge, a quick status toggle, right-side controls (locate, reset, layers), and a BottomSheet (peek: „47 prijava u ovom području" · half: list · full: list). Tapping a marker shows MapPreview in the sheet.
- Desktop: sidebar · list panel (filters, sort, virtualised Row cards, count) · map. The selected marker and row are highlighted together. Hover on a row highlights its marker.

### 12.3 Report detail (`/prijave/:number`)

- Mobile: gallery (swipe), StatusPill + category, title, meta (address/MZ, time, author or „Anonimno"), description, mini map, Timeline, official responses, comments, and a **sticky bottom action bar** (SupportCapsule · Prati · Komentariši).
- Desktop: left column (gallery, description, comments); right sticky panel (status card with the current step and estimate, support, follow and save, assigned institution, mini map, share).

### 12.4 Create report (`/prijavi`)

Six steps (spec §9). Each step is one screen with one decision. The progress indicator is always visible. The draft is saved continuously (IndexedDB). A safety notice appears where relevant. The review step shows everything with „Uredi" links per section. The success screen shows the arch animation, `SA-10042`, „Prati status", „Podijeli" and „Nazad na mapu".

### 12.5 Workspace queue (`/radni-prostor/prijave`)

Context bar (institution, city, **Simulacija** badge, link back to the public app) · KPI strip (Novo danas, Nedodijeljeno, Kasni, Čeka prvi odgovor, Zahtjevi za ponovno otvaranje) · filter toolbar · DataTable (Prioritet, #, Naslov + kategorija, Lokacija, Status, Dodijeljeno, Starost, Rok, Podrška) · a row opens the quick-triage side sheet (status change, assign, assess, official response) with „Otvori punu stranicu".

### 12.6 Analytics (`/:city/analitika`)

Range SegmentedControl (7 d / 30 d / 90 d / godina / prilagođeno) · KPI grid with deltas and N · line chart (created vs resolved) · bar chart (top categories) · donut (status mix, direct labels) · areas ranking · density grid map · methodology accordion. Every chart has a table toggle and a sufficiency message.

### 12.7 Institution profile (`/institucije/:slug`)

Warm InstitutionHeader · tabs: Prijave (assigned) · Službeni odgovori · Obavijesti · O instituciji (departments, hours, contacts, jurisdiction map) · KPI tiles hidden below the data-sufficiency threshold, with an explanation.

---

## 13. Accessibility rules (WCAG 2.2 AA)

| Criterion | Our rule |
|---|---|
| 1.4.3 / 1.4.11 Contrast | Text ≥ 4.5:1 (≥ 3:1 for large text); UI parts and graphics ≥ 3:1. Tokens are checked in CI. |
| 1.4.1 Use of colour | Status uses icon + label + shape. Charts use direct labels or patterns. Errors use an icon + text. |
| 1.4.10 Reflow | No horizontal page scroll at 320 px. Bounded scrollable regions (tables, chip rows) are deliberate and labelled. |
| 2.1.1 Keyboard | Everything is operable by keyboard, including map markers, the sheet, the gallery and the before/after slider |
| 2.4.7 / 2.4.11 Focus visible, not obscured | 2 px ring + offset. `scroll-padding` equals the sticky header and bottom-nav heights, so focused items are never hidden. |
| 2.5.7 Dragging | Sheet, slider and map all have button alternatives |
| 2.5.8 Target size | Key controls 44 × 44. Absolute minimum 24 × 24 with spacing. |
| 3.2.6 Consistent help | „Pomoć i kontakt" in the same place (footer + account menu) |
| 3.3.1 / 3.3.3 Errors | Inline and summary, with a suggestion |
| 3.3.7 Redundant entry | The wizard and edit flows carry data forward. City and location are prefilled from context. |
| 3.3.8 Accessible authentication | No cognitive tests or CAPTCHA puzzles. Paste and password managers allowed. Show/hide password. |
| 4.1.3 Status messages | `aria-live` for toasts, vote counts, upload progress and filter result counts |
| Language | `<html lang="bs">`. Content from Cyrillic sources is marked `lang="sr-Cyrl"`. |
| Landmarks | Skip link, `header`, `nav` (labelled), `main`, `aside`, `footer`, one `h1` per page, ordered headings |
| Maps and charts | The list view is the map alternative. Data tables back the charts. Descriptive summaries. |
| Media | Alt text from the user, or generated as „Fotografija prijave: {kategorija}, {adresa}" |

---

## 14. Token implementation (Tailwind v4)

```css
/* apps/web/src/styles/tokens.css (excerpt) */
@import "tailwindcss";

@theme {
  --font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Manrope Variable", "Inter Variable", ui-sans-serif, sans-serif;

  --color-green-50: #eef7f3;  --color-green-600: #176b53;  --color-green-900: #103f35;
  --color-moss-50: #f6f8f7;   --color-moss-600: #6e7d77;   --color-moss-700: #5b6b65;  --color-moss-900: #172521;
  --color-sand-100: #f3ede1;

  --color-bg: var(--color-moss-50);
  --color-surface: #ffffff;
  --color-text: var(--color-moss-900);
  --color-text-muted: var(--color-moss-700);
  --color-primary: var(--color-green-600);

  --color-status-resolved-solid: #1e8a5a;
  --color-status-resolved-text: #17714a;
  --color-status-resolved-tint: #e8f5ee;
  /* … all nine statuses … */

  --radius-sm: 6px; --radius-md: 8px; --radius-lg: 12px; --radius-xl: 16px; --radius-2xl: 24px;
  --shadow-md: 0 6px 16px -4px rgb(16 63 53 / .12), 0 2px 4px -2px rgb(16 63 53 / .06);
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --breakpoint-3xl: 120rem;
}
```

- shadcn's variables (`--background`, `--foreground`, `--primary`, `--ring`, `--radius`, …) are **mapped to our semantic tokens**, so generated components inherit the identity automatically.
- Components consume **semantic** tokens only (`bg-surface`, `text-muted`), never raw hex values. An ESLint/stylelint rule flags hex literals in TSX.
- Dark mode is **P2**. Semantic tokens make it a token-file addition, but maps and charts need their own dark variants and QA.

---

## 15. Visual audit rubric (anti-generic checklist)

Used at every visual QA gate (`TESTING.md` §8). Any "yes" is a defect to fix.

1. Does any screen still show shadcn defaults (zinc greys, uniform 0.5 rem radius, default focus ring, unstyled toasts)?
2. Are there grids of identical cards where a list, table or editorial layout would read better (spec §21)?
3. Any decorative gradients, blobs, glassmorphism, or stock illustrations?
4. Any emoji used as icons, mixed icon stroke widths, or unlabeled icon buttons?
5. Any Lorem ipsum, English strings in the Bosnian UI, Title Case, or inconsistent terminology (glossary §1.3)?
6. Any fabricated numbers, placeholder charts, or a dead button / fake interaction (spec §37)?
7. Weak hierarchy: more than one primary button per region, headings that don't scan, or everything centred?
8. Text below 4.5:1, below 12 px, or lines longer than about 80 characters?
9. Rainbow overload: badges or pills everywhere, category and status colours competing?
10. Desktop emptiness or stretching at 1440 and 1920 (thin columns lost in space, stretched paragraphs)?
11. Layout shift on load, spinners instead of skeletons, or missing empty and error states?
12. Default Leaflet blue markers or popups, or a map without attribution?
13. Horizontal overflow at 320 or 390 px, touch targets under 44 px for key actions?
14. Sticky elements covering focused content or form fields above the keyboard?
15. Animations that delay interaction, ignore reduced motion, or exist without purpose?
16. Does the screen communicate its purpose within ~5 seconds to a first-time visitor (spec §21)?
