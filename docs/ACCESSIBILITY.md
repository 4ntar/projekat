# Accessibility (Phase 10)

Target: WCAG 2.2 AA (docs/DESIGN_SYSTEM.md §11). This page records what was verified, how, and what
was **not** verified.

## 1. Automated checks (all passing on 2026-12-01)

| Check | How | Scope |
|---|---|---|
| axe-core WCAG 2.2 A/AA rules | `e2e/a11y.spec.ts` (T-A11Y-01/02), `@axe-core/playwright` in Chrome | 22 public pages + citizen (7), staff (4), moderator (1), admin (1) pages (initiative list, detail and form since Phase 12.1, the heat map since Phase 12.2, the citizen's public profile with recognitions since Phase 12.3), each on desktop (1440 px) and mobile (Pixel 7). Serious/critical fail the run; moderate/minor are printed. Result: **0 findings of any impact.** |
| Lighthouse accessibility | `lhci collect` (docs/PERFORMANCE.md §3) | 5 key pages: **100** each |
| Keyboard paths | `e2e/keyboard-reflow.spec.ts` T-KBD-01…04 | skip link → main; filter radio groups (one tab stop, arrows/Home/End); dialog focus trap and return on Escape; starting a report keyboard-only (heading takes focus on each step) |
| Reflow (1.4.10) | T-REFLOW-01 | 17 pages (incl. the initiative list and detail since Phase 12.1 and the heat map since Phase 12.2) at 320 px (= 400 % zoom of 1280) and 640 px (= 200 %): no horizontal scrolling |
| Reduced motion | T-MOTION-01/02 | OS setting and the in-app „Smanji animacije" both stop decorative animations |
| Lint | `eslint-plugin-jsx-a11y` (recommended) | every TSX file |

## 2. Defects found and fixed in this phase

- **Contrast:** the timeline's "next step" faded its text with `opacity-70` (3.1:1); ended
  announcements faded whole cards (`opacity-80`); analytics rank numbers, the sidebar section label and
  the workspace "Nedodijeljeno" used Ink 500 (3.94:1) for text; HIGH priority badges were white on Orange
  500 (2.9:1, now Orange 700, 5.9:1). Only decorative parts are faded now.
- **Map attribution hidden from screen readers:** the report-detail mini map had `role="img"` around
  Leaflet's attribution links (children of an image role are presentational). The map is the image now;
  the © OpenStreetMap credit is a real link beside it.
- **Label in name (2.5.3):** the bell's `aria-label` "Obavijesti (120)" did not contain the visible
  "99+"; it is named by its content now ("Obavijesti 3 nepročitane").
- **Focus lost after dialogs:** Radix returns focus only to a `DialogTrigger`; dialogs and sheets opened
  from state (announcement editor, workspace report sheet) dropped focus on `<body>`. Shared fix in
  `components/ui/return-focus.ts`. After publish/take-down, focus moves to the item heading.
- **Filter radio groups** on feed, map, analytics, notifications, news and moderation had one tab stop
  per option and no arrow keys; all use `components/patterns/Segmented.tsx` now.
- **Reflow:** three report-card grids and two analytics blocks used implicit grid columns that grew to
  their widest content (home, feed and resolved were 413–416 px wide at 320 px).
- **Disabled votes on touch:** the reason lived only in a hover tooltip; tapping now shows it as a toast,
  and it is the buttons' accessible description.
- **Offline:** network-only actions (photo upload, sending a report) are disabled with an explanation
  instead of failing (ARCHITECTURE §8.7).

Found later by the Phase 11 visual audit (`docs/VISUAL_AUDIT.md`): the admin tabs had one tab stop per
tab and no arrow keys (now the WAI-ARIA tabs pattern, VA-07); checkboxes were 22 × 22 px (24 now,
WCAG 2.5.8, VA-13); with no city chosen every city link in the nav was announced as the current page
(VA-19); the onboarding illustration rendered blank with reduced motion (VA-01).

Found by the E2E specs (`e2e/map.spec.ts` T-MAP-E2E-02): map markers are focusable `role="button"` elements,
but Leaflet 1.9 forwards Enter and Space only as key events, so a keyboard user could reach a marker and
not open it. The map page now activates markers on Enter and Space. Analytics KPI tiles are labelled
groups, so a figure is read with its label.

## 3. Not verified (needs a person and real assistive technology)

Automated tools find only part of WCAG issues (meaning, reading order, announcements and many
interaction problems need a person). These were **not run** in this phase:

| Check | Status |
|---|---|
| NVDA + Firefox/Chrome (Windows): landing → sign in → report wizard → report detail → vote/comment | not run |
| VoiceOver + Safari (iOS): same path, plus the bottom-sheet map and the pill navigation | not run |
| TalkBack + Chrome (Android): same path | not run |
| Browser zoom at 200 % / 400 % on a real desktop (reflow was checked by viewport width) | not run |
| Windows High Contrast / forced colours | not run |
| Real-device Safari quirks (safe areas, sticky footer, file input) | not run |

Suggested script for the manual pass: the demo scenario in docs/USER_FLOWS.md, once per screen reader,
noting anything announced wrongly, skipped, or not operable.
