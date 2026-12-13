# MojGrad.ba — User Flows & Information Architecture

Status: **approved** and built (written 2026-11-29, kept current with the code). Screens reference the routes in `ARCHITECTURE.md` §8.2 and the components in `DESIGN_SYSTEM.md` §10.

---

## 1. Personas

| Persona | Context | Goals | Design implications |
|---|---|---|---|
| **Amra** (34), Novo Sarajevo | Walks her children to school and commutes by tram. Uses an Android phone, often one-handed. | Report the dark crossing in under a minute. See whether anyone is fixing it. | Thumb-reachable CTA, camera-first wizard, saved drafts, clear status timeline, notifications |
| **Dragan** (61), Banja Luka | Retired engineer, tablet, reads Latin and Cyrillic, larger text setting | Report a broken bench in the park. Check what the city has resolved. | 200% zoom without breakage, Cyrillic-safe search, plain language, large targets |
| **Jasmin** (22), Mostar (guest) | Opens a report link shared on Viber | Understand the problem and its status without signing up | Fast public detail page, clear "what is this platform" cues, sign-up only at the moment of action |
| **Lejla** (29), officer, "Gradska uprava — Sarajevo (simulacija)" | Desk, two monitors, keyboard-first, 60+ reports a day | Triage quickly, assign correctly, respond officially, avoid mistakes | Dense table, filters, priority sort, quick-triage side sheet, confirmations, 409 conflict handling |
| **Haris** (38), field worker, „Gradska uprava — Sarajevo (simulacija)" (Phase 14.4) | Out on the street with a phone, often in gloves or in glare | See today's jobs, find the place, send photos of the finished work | Phone-first pages, the job's own photos and address first, large targets, camera and gallery buttons, no workspace |
| **Jasna** (52), city leadership, „Gradska uprava — Sarajevo (simulacija)" (Phase 14.5) | The mayor's office: a laptop before meetings, a phone between them | See how the city and each institution are doing, and where problems gather, without reading single reports | One read-only page, plain definitions next to every number, the municipality filter, institutions by name and never ranked |
| **Nermin** (40), moderator | Volunteer, short sessions | Clear flags fast and fairly, with recorded reasons | Queue with full context, one-click actions with a required reason, history |
| **Selma** (45), Super Admin | Platform operations | Onboard institutions and staff, maintain categories and sources, audit | Admin tables, verification workflow, read-only audit with filters |

---

## 2. Information architecture

```mermaid
flowchart TB
  root["/ Landing"] --> gradovi["/gradovi City selection"]
  root --> city["/:city Home"]
  city --> mapa["/:city/mapa Map"]
  city --> feed["/:city/prijave Feed"]
  city --> rijeseno["/:city/rijeseno Resolved"]
  city --> analitika["/:city/analitika Analytics"]
  city --> ploca["/:city/oglasna-ploca Notice board and news"]
  city --> ogradu["/:city/o-gradu City overview"]
  city --> inst["/:city/institucije Institutions"]
  inst --> instp["/institucije/:slug Institution profile"]
  feed --> detail["/prijave/:number Report detail"]
  mapa --> detail
  detail --> uredi["/prijave/:number/uredi Edit (author)"]
  city --> prijavi["/prijavi Create (wizard)"]
  subgraph account["Signed in"]
    akt["/aktivnosti Obavijesti · Praćeno"]
    profil["/profil"] --> mine["/profil/prijave"]
    profil --> saved["/profil/sacuvano"]
    postavke["/postavke"]
  end
  subgraph auth["Auth"]
    login["/prijavi-se"]; reg["/registracija"]; forgot["/zaboravljena-lozinka"]; reset["/nova-lozinka"]; verify["/potvrda-emaila"]
  end
  subgraph staff["Radni prostor (staff)"]
    ws["/radni-prostor"] --> wsq["/radni-prostor/prijave"] --> wsd["/radni-prostor/prijave/:number"]
    ws --> wsm["/radni-prostor/mapa"]; ws --> wsa["/radni-prostor/analitika"]; ws --> wsi["/radni-prostor/institucija"]; ws --> wsh["/radni-prostor/aktivnost"]
    ws --> wsr["/radni-prostor/radnici Terenski rad"]
    ws --> wsg["/radni-prostor/grad Pregled grada (leadership, read-only)"]
  end
  subgraph field["Field worker (Phase 14.4)"]
    zadaci["/zadaci Moji zadaci"] --> zadatak["/zadaci/:taskId Task"]
    pozivnica["/pozivnica Invitation"]
  end
  mod["/moderacija"]
  admin["/admin + sub-pages"]
  legal["/privatnost · /uslovi-koristenja · /izvori-podataka"]
```

### 2.1 Navigation model

| Context | Mobile (< 1024) | Desktop (≥ 1024) |
|---|---|---|
| Citizen and guest | Top bar (mark, city pill, search, bell) + **bottom nav**: Početna · Mapa · **Prijavi** · Aktivnosti · Profil | Sidebar (city switcher, Početna, Mapa, Prijave, Riješeno, Analitika, Oglasna ploča, Institucije; Aktivnosti, Profil, Postavke) + top utility bar (search, "Prijavi problem", bell, avatar) |
| Guest taps Prijavi / Aktivnosti / Profil | A friendly sign-in sheet explains the benefit, then returns to the intended action after sign-in | Same, as a dialog |
| Staff and leadership (since Phase 15.1, ADR 029) | Sign-in opens the workspace (`/radni-prostor`) or the city overview (`/radni-prostor/grad`). Its header: „Javna stranica", the bell (`/aktivnosti`), Postavke and Odjavi se, as icons. The public pages open in a viewer mode with a bar back and no citizen controls; the bottom nav's last item is „Radni prostor" or „Pregled grada" | Same, with the labels next to the icons |
| Field worker (since Phase 15.1) | Sign-in opens their own app on „Moji zadaci" (`/zadaci`): the tasks, Postavke and Odjavi se, nothing else. An account the municipality made first chooses its own password at `/prva-prijava` (Phase 15.3, J21) | Same, one column |
| Moderator / Super Admin | Account menu entries „Moderacija" / „Administracija" | Same |

---

## 3. Use cases

```mermaid
flowchart LR
  G([Guest]) --- U1((Browse map, feed, reports))
  G --- U2((View analytics, news, institutions))
  C([Citizen]) --- U3((Report a problem))
  C --- U4((Vote · comment · follow · save))
  C --- U5((Confirm resolution / request re-review))
  C --- U6((Flag inappropriate content))
  C --- U7((Manage profile, sessions, notifications))
  O([Institution staff]) --- U8((Triage · classify · set severity))
  O --- U9((Change status with evidence))
  O --- U10((Assign to institution / department))
  O --- U11((Post official response / announcement))
  O --- U12((Review reopen requests))
  O --- U13((Workspace analytics · CSV))
  IA([Institution admin]) --- U14((Edit institution profile, departments))
  M([Moderator]) --- U15((Resolve flags · hide / restore content))
  SA([Super Admin]) --- U16((Cities · units · categories · news sources))
  SA --- U17((Institutions · verification · memberships · roles))
  SA --- U18((Audit log · system health))
  C -. "is a" .-> G
  O -. "is a" .-> C
  IA -. "is a" .-> O
```

---

## 4. Journeys

Each journey lists steps, the system response, and the states that must exist. Acceptance criteria reference these as `J<n>.<step>`.

### J1. First visit and city selection (guest)

| # | Screen | User | System |
|---|---|---|---|
| 1 | `/` Landing | Opens mojgrad.ba | Purpose in one line („Prijavi problem u svom gradu i prati kako se rješava"), real pulse numbers across cities, a primary CTA „Odaberi grad", a secondary „Kako funkcioniše" |
| 2 | `/gradovi` | Picks Sarajevo | Saves the preference (localStorage for guests), routes to `/sarajevo` |
| 3 | `/sarajevo` | Scrolls | Hero „Zajedno za ljepše Sarajevo.", pulse, latest, priorities, map preview, resolved, news |
| 4 | — | Returns next day | `/` redirects to `/sarajevo` (known preference) |

Edge cases: no cities loaded (ErrorState + retry); location permission is never requested on landing.

### J2. Registration and e-mail verification

| # | Screen | User | System |
|---|---|---|---|
| 1 | Any gated action | Taps „Prijavi" | Sign-in sheet: „Za prijavu problema potreban je nalog" with „Registruj se" / „Prijavi se" |
| 2 | `/registracija` | E-mail, display name, password, primary city (prefilled from context), accepts terms (linked) | Inline validation, password guidance, show/hide toggle |
| 3 | — | Submits | `202`: „Provjeri e-mail" screen (Mailpit in dev). The same response for existing addresses (SECURITY §3.6). |
| 4 | `/potvrda-emaila?token=` | Opens the link | Verified. Signed-in session. Returns to the intended action (`next`) with a success toast. |

Edge cases: expired link (offer resend), already verified (go on), mail disabled (immediate `201` and session).

### J3. Sign in, session expiry, password reset

| # | Screen | User | System |
|---|---|---|---|
| 1 | `/prijavi-se` | E-mail + password (+ „Zapamti me") | Success: back to `next`. Failure: a generic error. Throttling: „Previše pokušaja, pokušaj za X min". |
| 2 | Any | Session expires mid-task | A `401` keeps the in-progress draft. A dialog asks to sign in again. Afterwards the user returns with the state intact. |
| 3 | `/zaboravljena-lozinka` | Enters e-mail | Always „Ako nalog postoji, poslali smo upute" |
| 4 | `/nova-lozinka?token=` | Sets a new password | The token is stripped from the URL. Success: all sessions revoked, signed in fresh, notice e-mail. |

### J4. Report a problem (core flow, mobile-first)

```mermaid
flowchart TD
  S([Tap Prijavi]) --> A{Signed in and verified?}
  A -- no --> L[Sign-in sheet → J2/J3] --> S
  A -- yes --> D{Draft exists?}
  D -- yes --> R["Nastavi nacrt?" Continue / Discard]
  D -- no --> C1
  R --> C1
  C1[1. Kategorija: grouped cards + search] --> C2[2. Opis: title, description, examples, safety hint if relevant]
  C2 --> C3[3. Fotografije: camera / gallery, compress, upload with progress, ≤ 6]
  C3 --> C4[4. Lokacija: my location (asks permission now) / move map under pin / address search on submit]
  C4 --> V{Inside coverage?}
  V -- other city --> SW[Suggest switching city] --> C4
  V -- none --> OUT[Out of coverage message] --> C4
  V -- yes --> C5[5. Slične prijave: candidates by category + distance + text]
  C5 -- Podrži postojeću --> SUP[Upvote + follow existing, discard draft with undo] --> DET([Existing report detail])
  C5 -- Ovo je drugi problem / none found --> C6[6. Pregled: all fields + Uredi links, anonymity toggle]
  C6 --> SUB{Online?}
  SUB -- no --> OFF[Stays a draft: Nije poslano, retry when online]
  SUB -- yes --> POST[POST /reports with clientSubmissionId]
  POST -- 201/200 --> OK([Success: arch animation, SA-10042, Prati status, Podijeli])
  POST -- error --> ERR[Keep draft, show reason, retry]
```

| Step | Details and states |
|---|---|
| 1 Category | 17 categories in 8 families, a „Kada odabrati" hint per card, search. Selecting one advances automatically. |
| 2 Description | Title (8–120) with live counter and examples („Npr. Ne radi ulična rasvjeta kod škole"), description (20–2000) with prompts (what, since when, risk). A safety notice for dangerous categories. A permanent footnote: „Za hitne slučajeve pozovi 122 / 123 / 124" (numbers verified before launch). |
| 3 Photos | „Fotografiši" (`capture=environment`) and „Iz galerije". Client resize to ≤ 2048 px WebP/JPEG (EXIF dropped). Upload starts immediately with a progress ring. Errors per file (format, size, network). Optional („Preskoči"). Privacy hint about faces and plates. |
| 4 Location | Fixed centre pin, the map moves beneath it. „Koristi moju lokaciju" asks permission only on tap. Denied: a message plus manual selection. Address search runs on submit only (provider policy). Reverse geocode suggests the address text (editable). Location note optional. |
| 5 Similar | Up to 5 candidates within ~250 m, same category family, open or recently resolved. Shows the distance, status and support. Skipped silently if none. |
| 6 Review | Summary with photos, map thumbnail and „Objavi anonimno" (explained). Submit is disabled while photos are still uploading, with a status line. |
| Success | Reference `SA-10042`, „Prijava je vidljiva na mapi", „Prati status" (already following), share, „Prijavi još jedan problem". |

Edge cases: app closed mid-flow (the draft is restored); offline (the draft persists and is labelled; submit is disabled); upload failure (per-photo retry); `409 REPORT_NOT_EDITABLE`; `422 LOCATION_OUT_OF_COVERAGE`; rate limit (`429` with a friendly explanation); duplicate submit (idempotent).

### J5. Explore the map

| # | Mobile | Desktop |
|---|---|---|
| 1 | Map at city zoom. Sheet peek: „47 prijava u ovom području" | List (left) and map (right) in sync |
| 2 | Pans and zooms: points reload (debounced). Clusters split. | Same. The list follows the viewport. |
| 3 | Taps a marker: MapPreview in the sheet. „Detalji" opens the report. | Clicks a marker: its row scrolls into view and is highlighted. Clicking a row runs `zoomToShowLayer` and opens the preview. |
| 4 | „Filteri": status, category, date, then apply. The URL updates. | Inline filters. Chips show what is active. |
| 5 | „Moja lokacija" (permission on tap), „Resetuj prikaz" | Same |

States: loading (skeleton rows, map shimmer-free), empty viewport („Nema prijava ovdje — pomjeri mapu ili promijeni filtere"), truncated (`truncated: true` → „Približi za sve prijave"), tile failure (map area message, the list keeps working), keyboard (Tab through markers, Enter opens the preview), „Prikaži kao listu" toggle.

### J6. Support and discuss

| # | User | System |
|---|---|---|
| 1 | Taps „Podržavam" | Optimistic fill and count. `PUT /vote`. On failure: roll back with the toast „Glas nije sačuvan". |
| 2 | Taps again | Removes the vote (`DELETE /vote`) |
| 3 | Taps „Nije prioritet" | Switches the vote. An explainer appears on first use: „Glas izražava prioritet, ne potvrđuje tačnost." |
| 4 | Writes a comment | Posted with an optimistic append. Edit and delete own. One reply level. Linkified URLs. |
| 5 | „Prati" / „Sačuvaj" | Toggles with toasts. Saved reports appear in `/profil/sacuvano`. |
| 6 | „Prijavi neprimjeren sadržaj" (menu) | Reason sheet (spam, uvredljivo, privatnost, moguć duplikat, …) → „Hvala, moderatori će pregledati" |

Disabled states with reasons: guest (sign-in sheet), author („Ovo je tvoja prijava"), closed report („Glasanje je zatvoreno — prijava je riješena").

### J7. Follow progress and notifications

| # | Event | Recipient | Notification text (example) |
|---|---|---|---|
| 1 | Status → VERIFIED / IN_PROGRESS / RESOLVED / REJECTED / DUPLICATE / REOPENED | Author (every public status change) + followers (these significant ones) | „Tvoja prijava #10042 je u statusu Radovi u toku — Služba za javnu rasvjetu" |
| 2 | Official response | Author + followers | „Službeni odgovor na prijavu #10042" |
| 3 | Reply to my comment | Parent comment author | „Amra je odgovorila na tvoj komentar" |
| 4 | Content moderated | The content's author | „Tvoj komentar je sakriven: razlog …" |
| 5 | Assignment | Members of the assigned institution | „Nova dodijeljena prijava #10042" |

The unread badge appears on Aktivnosti (mobile) and the bell (desktop). Tapping a notification opens the report at the relevant timeline entry and marks it read. „Označi sve kao pročitano". Pushes to the phone for some of these: J19. Dedupe: one notification per event per recipient.

### J8. Resolution feedback and reopen request

| # | Actor | Action | System |
|---|---|---|---|
| 1 | Citizen (any verified) | Opens a RESOLVED report: „Da li je problem zaista riješen?" | Two options: „Da, riješeno je" / „Nije riješeno" |
| 2 | Citizen | „Nije riješeno" + reason (+ optional photo) | Recorded (once per resolution cycle, ≤ 30 days). The report shows „1 zahtjev za ponovno razmatranje". The staff queue shows it. |
| 3 | Staff | Reviews in `/radni-prostor` → „Prihvati" (with reason) | RESOLVED → REOPENED. The timeline shows that it was triggered by citizen feedback. Notifications sent. |
| 3′ | Staff | „Odbij" with a public explanation | The feedback is marked declined. The citizen is notified with the explanation. |

### J9. Staff triage → assign → progress → resolve (presentation core)

```mermaid
sequenceDiagram
  actor L as Lejla (officer)
  participant W as Workspace UI
  participant A as API
  L->>W: Opens /radni-prostor (overview KPIs)
  L->>W: Queue sorted by priority, filter "Nedodijeljeno"
  W->>A: GET /workspace/reports?city=sarajevo&assigned=unassigned&sort=priority
  L->>W: Opens #10042 (quick-triage sheet)
  L->>W: Status → Potvrđeno (expectedStatus SUBMITTED)
  W->>A: PATCH /reports/:id/status
  A-->>W: 200 (history entry) / 409 if changed meanwhile
  L->>W: Severity → Visoka, estimate 15. 12.
  W->>A: PATCH /reports/:id/triage
  L->>W: Assign → Služba za javnu rasvjetu / Odjel održavanja
  W->>A: PUT /reports/:id/assignment
  L->>W: Status → Radovi u toku (confirm dialog: followers will be notified)
  W->>A: PATCH /reports/:id/status
  Note over A: notifications to author + followers
  L->>W: Upload "after" photo, Status → Riješeno + public note
  W->>A: POST /uploads/images (RESOLUTION) → PATCH status {evidenceImageIds}
  A-->>W: 200, analytics cache invalidated
```

States: 409 conflict („Prijavu je u međuvremenu ažurirao drugi službenik — osvježi"), reason required, evidence upload failure, a confirm dialog for every notifying status change, success toasts, an undo window (none: status changes are final, so the dialog prevents mistakes).

### J10. Institution profile

| # | Actor | Flow |
|---|---|---|
| 1 | Anyone | `/institucije/:slug`: header (Simulacija/Verified badge), stats (with N), tabs (assigned reports, official responses, announcements, about) |
| 2 | Institution admin (P1) | `/radni-prostor/institucija`: edit description, contacts, working hours, departments. Preview, then save (audited). |
| 3 | Staff (P1) | Publish an announcement (type, title, body, validity, optional location): it appears in the news section and on the profile |

### J11. Moderation

| # | Actor | Flow |
|---|---|---|
| 1 | Citizen | Flags content with a reason |
| 2 | Moderator | `/moderacija` queue (priority: PRIVACY first, then by flag count and age) showing the content, context, author history summary and existing flags |
| 3 | Moderator | „Sakrij" (reason required, author notified, image quarantined) / „Odbaci prijavu" (no action, note) / „Moguć duplikat" (forward to staff with the candidate) |
| 4 | Author | Sees the hidden state with the reason on their content |

### J12. Super Admin operations

| # | Flow |
|---|---|
| 1 | Create or edit a city (slug validated against the reserved list, grammar forms, bbox, cover with attribution) |
| 2 | Create an institution: verification `UNVERIFIED`/`SIMULATED`, then `VERIFIED` after real confirmation (step-up re-auth in P1) |
| 3 | Grant membership: search for the existing user by e-mail, choose institution, role and department. The user's sessions are revoked so the new permissions apply. |
| 4 | Change a platform role (not self; last-admin guard; confirm dialog) |
| 5 | Manage news sources: URL check, permission status, display mode, activate, „Osvježi sada", health |
| 6 | Audit log: filter by actor, action, entity or date. Read-only. Export CSV. |

### J13. Analytics

| # | Actor | Flow |
|---|---|---|
| 1 | Anyone | `/:city/analitika`: choose a range. KPIs with deltas and N. Charts with table toggles. Methodology popovers. |
| 2 | Anyone | Insufficient data: „Premalo podataka za pouzdan prikaz (N = 3)" instead of a misleading chart |
| 3 | Staff | `/radni-prostor/analitika`: aging, workload, overdue, awaiting first response, weekly and monthly progress → „Izvezi CSV" |

### J14. Notice board and news (the board since Phase 14.3)

`/:city/oglasna-ploca` („Oglasna ploča"): the institutions' official announcements in four groups: „Sada na snazi", „Uskoro", „Ostala obavještenja" (no dates) and a collapsed „Arhiva" (ended in the last 30 days); the rule is ARCHITECTURE §10.5. Filters by type and institution live in the URL; with nothing matching, „Nema obavještenja za odabrane filtere" and „Poništi filtere". Each card shows the type (icon + label), a phase pill („U toku", „Uskoro", „Završeno"), the institution with its „Simulacija" or „Demo" label, the text, the area and the dates. The „Vijesti" tab (`?prikaz=vijesti`) holds the labelled demo news with the note that they are invented and a link to `/izvori-podataka`. The city home shows up to three announcements in force („Obavještenja na snazi") with a link to the board. The old `/:city/vijesti` redirects to the board (to the news tab when it asked for news). External feeds stay off (owner decisions Q4 and Q20), so there is no source-down state.

### J15. Citizen initiatives (built in Phase 12.1)

- **Find:** sidebar „Inicijative" on desktop; on phones the home section „Inicijative građana" (up to three active ones, or a short empty state with the link). List „Aktivne / Završene" with a kind filter, both in the URL.
- **Take part:** detail (organiser, when and where, goal, updates, „Nije službeno odobreno" unless endorsed) → „Podržavam" / „Učestvujem" as pressed toggles (signed in with a verified e-mail; a guest gets „Prijavi se" with a way back). Others see only the number of participants.
- **Organise:** „Pokreni inicijativu" → form (kind, title, goal, description, optional time and place, up to four photos) → the detail with the organiser's panel: edit, schedule (once a start time is set), post updates (an important one notifies supporters and participants), complete or cancel behind a confirmation (both notify). The organiser sees who signed up by display name.
- **Endorse:** staff of an institution in that city open the detail and choose „Službeno podrži" for their institution; the organiser, supporters and participants are notified. Only that institution or a Super Admin can withdraw or change it.
- Not built: photos added at completion, messages between participants, calendar export, initiatives on the main map, attendance confirmation.

### J16. Account settings

`/postavke`: Profil (display name, primary city, public profile toggle) · Lozinka i uređaji (change password, active sessions with revoke) · Pristupačnost (reduce motion) · Obavještenja na telefonu (Phase 14.6, J19) · Aplikacija (install) · Brisanje računa (explains anonymisation, requires the password + typing „OBRIŠI"). The privacy policy is linked from the profile menu. Not built: avatars, and per-type settings for the in-app notifications.

### J17. Field work (built in Phase 14.4)

- **Build the crew:** the institution admin opens „Terenski rad" (`/radni-prostor/radnici`) → „Dodaj radnika" → „Pošalji pozivnicu" with an e-mail address → the invitation is listed under „Poslani pozivi" (resend or withdraw). Since Phase 15.3 the same card also makes the account itself („Napravi račun", J21). Removing a worker asks for confirmation and cancels their active tasks; the officers who gave them are notified.
- **Join:** the invitee opens the e-mail link (`/pozivnica`) → sees which institution invites which address and what a worker may do → signs in or registers with that address (the link survives as `next`; a new account confirms its e-mail first) → „Prihvati poziv" → „Moji zadaci". Signed in with another account: „Odjavi se i prijavi drugim nalogom".
- **Give a task:** an officer of the report's institution opens the report in the workspace → tab „Teren" → picks a worker, writes what to do, an optional due time and, if the lifecycle allows, „Označi prijavu kao „U toku"" → „Daj zadatak". The worker is notified.
- **Do the work:** the worker opens the notification or „Moji zadaci" (to do, waiting for review, finished in the last 30 days) → the task: instructions, the report's photos, address and location, „Upute do lokacije" (Google Maps in a new tab) → „Uslikaj" or „Iz galerije" for one to three photos, an optional note → „Pošalji na pregled".
- **Review:** „Terenski rad" lists waiting work first → „Odobri i riješi prijavu" with a public resolution note (the report becomes „Riješeno" with the worker's photos, without the worker's name) or „Vrati na doradu" with a note (the worker sees it on the task and sends new photos).
- Not built: GPS check-in or tracking, time sheets, routes over several tasks, chat, offline completion, rankings of workers.

### J18. Command centre and city overview (built in Phase 14.5)

- **Start the day (staff):** Lejla opens `/radni-prostor` → the city's tiles first (Kasni opens the queue with „Samo kasne") → „Prijave moje institucije": open and overdue for her institution and one chip per status (a chip opens the queue with that status and institution) → on a phone, „Prikaži na mapi" opens the map of those reports (a marker opens the report sheet) → the overdue, unassigned and top-priority lists → „Terenski rad" with „čeka pregled" first → what citizens said about resolved reports (a comment opens the report) → air quality and the notices in force.
- **See the city (leadership):** Jasna signs in → the sidebar and the profile offer „Pregled grada" → `/radni-prostor/grad` (a leader asking for `/radni-prostor` or any staff page lands here) → now (open, overdue, unassigned) and the period (reported, resolved, first response, resolution, reopened, confirmed by citizens), each with its N → the trend (or its table) → every institution by name with its volume and times → areas („Prijave po području na mapi" opens the map's area view) and categories → endorsed initiatives, air quality, the notices → „Kako računamo".
- **A municipality:** Emir, in „Općinske službe — Centar", opens on Centar; the Općina select switches to „Cijeli grad" or another municipality, kept in the URL with the period.
- **A municipality's staff (Phase 15.2):** Alen, an officer of „Općinske službe — Centar", opens `/radni-prostor` → „Moje područje": all of Centar's reports and those assigned to his service, closed ones included (Ukupno, Otvoreno, Kasni, Riješeno; one chip per status) → a figure or chip opens the queue on the area → the queue opens on „Moje područje (Centar)" by default; „Cijeli grad" is one choice away → the three lists show his area → „Uvid" opens the city overview on Centar, read-only.
- **Platform support:** a Super Admin opens „Pregled grada" for any city (`?grad=`), without a membership.
- **Granting the role:** a Super Admin adds the person in `/admin` → the institution → „Rukovodstvo" (offered only for a city administration, municipality or district government).
- Not built: PDF or CSV exports, custom date ranges, figures per person, reports sent by e-mail.

### J19. Notifications on the phone (built in Phase 14.6)

- **Turn on:** Postavke → „Obavještenja na telefonu" → „Na ovom uređaju" → the browser asks for permission (only now) → allowed: „Obavještenja su uključena na ovom uređaju." → „Pošalji probno obavještenje" shows „Probno obavještenje" on the device within seconds. Refused: the section says how to allow it in the browser's settings.
- **Choose:** „Šta ti javljamo", for all the person's devices: Prijave (own and followed: status, official response; on), Terenski rad (only with a membership; on), Kvalitet zraka (only while air quality is on; off), Oglasna ploča (off). The line under the title says how many devices receive pushes.
- **Receive:** Amra's pothole moves to „U toku" → her phone shows „Prijava je sada: U toku" with „#10042 Rupa kod škole" → a tap opens the report at its timeline. A worker gets „Novi terenski zadatak" (→ the task), an officer „Posao čeka tvoj pregled" (→ „Terenski rad") and, on weekday mornings, „Jutarnji pregled: prijave koje kasne" (→ the queue with „Samo kasne"). With the kinds on: „Zrak u Sarajevu je nezdrav" (→ the air page, once a day) and „Novo obavještenje: {institucija}" (→ the notice board).
- **iPhone and iPad:** in a Safari tab the section explains: Podijeli → Dodaj na početni ekran, then open MojGrad.ba from there (iOS 16.4 or newer).
- **Stop:** the switch off, or signing out (that device), „Odjavi" on another device, „Odjavi sve ostale uređaje", a password change, or deleting the account.
- Not built: e-mail notifications, quiet hours, action buttons in the notification, native apps.

### J20. Each role in its own interface (built in Phase 15.1)

- **Citizen:** signs in → their city's home, as before: report, vote, comment, profile.
- **Municipality:** Općinske službe — Centar's account signs in → `/radni-prostor` (the command centre, since Phase 15.2 with „Moje područje" and the „Uvid" tab, J18). „Javna stranica" opens the public app as citizens see it, with „Gledaš javnu stranicu… ← Nazad u radni prostor" on top; the report page shows support and comments, but voting says „Glasaju građani, ne računi institucija" and there is no comment box. An official answer is given in the workspace's report sheet („Odgovor").
- **Leadership:** signs in → „Pregled grada"; the same viewer mode on the public pages.
- **Field worker:** signs in → „Moji zadaci" in a small app of its own (tasks, Postavke, Odjavi se). The public pages, if opened, lead back with „Nazad na zadatke".
- **A citizen's address in an institution's account:** `/prijavi`, `/profil`, `/moje-prijave` or the initiative form send it to its own home; the API refuses the citizen's actions with `INSTITUTION_ACCOUNT`.
- **Signing out** from the workspace or the worker app ends on the sign-in page.
- A person who works for an institution and wants to report as a citizen uses a separate, personal account.

### J21. A worker's account made by the municipality (built in Phase 15.3)

- **Make it:** the municipality's admin opens „Terenski rad" → „Dodaj radnika" (opens on „Napravi račun") → the worker's name and e-mail → „Napravi račun" → a dialog „Račun je napravljen": the e-mail to sign in with, the temporary password in large monospace letters with „Kopiraj", until when it works (7 days) and that it will not be shown again → „Gotovo". The admin gives the two to the worker in person (on paper or by phone); nothing is e-mailed.
- **An address that already has an account:** „Ova adresa već ima račun na MojGrad.ba. Pošalji joj pozivnicu." with „Pošalji pozivnicu na ovu adresu", which opens „Pošalji pozivnicu" with the address filled in and the focus on „Pošalji poziv" (J17).
- **First sign-in:** the worker opens MojGrad.ba on the phone → „Prijavi se" with the e-mail and the temporary password → „Izaberi svoju lozinku": which institution made the account, a new password twice, „Prihvatam uslove korištenja i politiku privatnosti" → „Sačuvaj i nastavi" → „Moji zadaci". Every other page leads back to this step until it is done; the terms and the privacy policy open from it. „Nije tvoj račun? Odjavi se" signs out.
- **Lost or late:** while the worker waits for the first sign-in, the row says „Čeka prvu prijavu · lozinka vrijedi do …" (or „Privremena lozinka je istekla") → „Nova lozinka" → confirm → a new dialog with a new temporary password; the old one stops working and the worker is signed out everywhere. A sign-in with an expired temporary password says that the institution's admin can give a new one.
- **Afterwards:** the password is the worker's own: the admin's „Nova lozinka" button disappears, and „Zaboravljena lozinka" resets it by e-mail.
- **Removing** a worker who never signed in deletes the account with the membership, so the address can be used again.
- Not built: handing the password over by QR code, an admin resetting a password the worker has already chosen.

---

## 5. Final presentation scenario (spec §38) mapped to the product

| # | Step | Screen | API | Observable result |
|---|---|---|---|---|
| 1 | Citizen creates an account | `/registracija` → Mailpit → `/potvrda-emaila` | `POST /auth/register`, `POST /auth/verify-email` | Signed in, verified |
| 2 | Chooses Sarajevo | City field at registration or `/gradovi` | `PATCH /users/me` | City home: „Šta se dešava u Sarajevu" (stored grammatical form) |
| 3 | Notices a broken streetlight | `/prijavi` step 1 | `GET /categories` | Category „Pokvarena javna rasvjeta" selected |
| 4 | Photographs it | Step 3 | `POST /uploads/images` | Thumbnail with progress, stored without EXIF |
| 5 | Marks the location | Step 4 | `GET /geo/reverse` | Pin plus address text |
| 6 | Creates the report | Steps 5–6 | `GET /reports/similar`, `POST /reports` | Success screen `SA-10xxx` |
| 7 | Visible on the public map | `/sarajevo/mapa` (guest window) | `GET /reports/map` | Marker with the SUBMITTED style |
| 8 | Second citizen supports and comments | Report detail (second browser) | `PUT /vote`, `POST /comments` | Support +1 and the comment is visible on the report (a new comment does not notify the author by default, per spec §18 "ne slati nepotrebne obavijesti") |
| 9 | Officer opens the dashboard | `/radni-prostor` | `GET /workspace/overview` | KPIs include the new report |
| 10 | Reviews and verifies | Quick-triage sheet | `PATCH /status` (→ VERIFIED) | Timeline updated |
| 11 | Assigns to a service | Assign control | `PUT /assignment` | „Dodijeljeno: Služba za javnu rasvjetu" |
| 12 | Status → IN_PROGRESS | Status control + confirm | `PATCH /status` | Timeline: „Radovi u toku" |
| 13 | Citizen gets a notification | `/aktivnosti` (citizen window) | `GET /notifications/unread-count` (poll) | Badge shows one unread per status change. Opens the report. |
| 14 | Officer adds an "after" photo | Status sheet | `POST /uploads/images` (RESOLUTION) | Evidence thumbnail |
| 15 | → RESOLVED | Status control + note | `PATCH /status` (evidence attached) | Before/after visible: the citizen's photo in the gallery, the officer's photo on the „Riješeno" timeline entry |
| 16 | Analytics change | `/sarajevo/analitika` | `GET /analytics/.../summary` | „Riješeno" +1 immediately (cache invalidated) |
| 17 | Full transparent lifecycle | Report detail | `GET /reports/:id/history` | Timeline: Zaprimljeno → Potvrđeno → Radovi u toku → Riješeno, with institution, reasons, photos, times |

This scenario is automated as the E2E spec `e2e/demo-scenario.spec.ts` (`TESTING.md` §6.3) and rehearsed manually before the presentation.

---

## 6. Cross-cutting edge cases

| Situation | Behaviour |
|---|---|
| Offline | Banner. Reads served from the TanStack cache where available. Writes disabled with an explanation. Wizard drafts persist locally and are labelled „Nije poslano". |
| Slow network | Skeletons. Optimistic updates for toggles. Uploads with progress and per-file retry. Map requests cancelled on pan (AbortController). |
| Location denied | Manual map selection. „Nearby" sections fall back to „Najnovije u gradu". Never a dead end. |
| Session expired | Draft kept. Re-auth dialog. Original action resumed. |
| 403 on a direct URL | Access-denied page (spec page 29) explaining why, with a link home (no internal details) |
| 404 report | „Prijava nije pronađena ili više nije dostupna" with links to the map and feed |
| Hidden content (author view) | A banner with the moderation reason and a contact link |
| Concurrent staff edits | `409` → a dialog with the current state and „Osvježi" |
| Empty city (new city) | Encouraging empty states („Budi prvi koji će prijaviti problem u Bihaću") |
| Demo mode | Persistent banner. „Simulacija" badges. Demo news labelled. |
