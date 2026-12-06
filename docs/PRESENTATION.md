# Presentation readiness

The final presentation (spec §38) shows the 17-step scenario from `USER_FLOWS.md` §5 on the hosted demo, with the local stack as the fallback. The same scenario runs automatically as `e2e/demo-scenario.spec.ts` (T-DEMO-01). How the hosted demo is run: `OPERATIONS.md`.

---

## 1. Checklist

**The day before**

- [ ] The latest `main` is deployed and its CI run is green, including the demo scenario and the Docker job.
- [ ] Demo data reset (§2), so the report dates count back from the presentation day.
- [ ] A backup taken after the reset (`OPERATIONS.md` §6.1) and copied off the laptop.
- [ ] The client address check done once (`OPERATIONS.md` §4).
- [ ] One full rehearsal (§3) on the presentation laptop and phone, with a timer.
- [ ] Plan B starts on the laptop (§5) and Plan C's screenshots are on a USB stick.
- [ ] If the audience will try the app on one Wi-Fi: `RATE_LIMIT_IP_FACTOR` set (§6).

**On the day**

- [ ] At least 5 minutes before you need it, open the site. That wakes the Render service and the Neon database (§4).
- [ ] Sign in to the three browser profiles (§3) and open the starting pages.
- [ ] Keep one tab active: reload it every 10 minutes or so while you wait, because the service sleeps after 15 minutes without requests.
- [ ] Have the e-mail inbox for the new account open on the phone.

---

## 2. Reset the demo data

Rebuilds the hosted demo's data from your laptop. The running app sees the new data at once; Render is not involved.

```powershell
$env:DEMO_DATABASE_URL = "<Neon owner URL of mojgrad_demo, pooling off>"
$env:SEED_DEMO_PASSWORD = "<the demo password set in Render>"
npm run demo:reset
```

- It refuses to run unless the database name ends in `_demo` and `SEED_DEMO_PASSWORD` is set (at least 12 characters, not the local demo password).
- It empties every table except the migration history, then seeds again: 11 cities, the simulated institutions, the demo accounts and 360 demo reports dated relative to now.
- Everything else goes too: accounts registered on the hosted demo (yours included, so the address can register again), uploaded photos and every session. Sign in again afterwards and reload the app once in each browser profile.
- Run it well before the presentation, never during it, and take a backup afterwards.

`DEMO_DATABASE_URL` is deliberately not `MIGRATOR_DATABASE_URL`: the local `.env` sets that one, and a forgotten variable must never reset the wrong database. Close the PowerShell window afterwards, so the connection string doesn't linger.

---

## 3. Rehearsal script

**Windows and accounts**

| | Who | Where | Account |
|---|---|---|---|
| A | Citizen A | The phone | Registered live with an e-mail address you can open on the spot |
| G | Guest | A private window on the laptop | Not signed in |
| B | Citizen B | Browser profile 2 | `sara.mujkic@demo.mojgrad.local` |
| O | Officer of the city coordinator (Gradska uprava Sarajevo) | Browser profile 3 | `mirza.delic@demo.mojgrad.local` |

On the hosted demo the demo accounts' password is `SEED_DEMO_PASSWORD`; in the local fallback it is the repository's demo password (`apps/api/prisma/seed/README.md`). The demo accounts' domain cannot receive e-mail: don't request password resets for them.

**Steps**

| # | Window | Do | The audience sees |
|---|---|---|---|
| 1 | A | `/registracija`: „Ime za prikaz", e-mail, password, „Tvoj grad" Sarajevo, accept the terms, „Napravi račun". Open the verification e-mail (hosted: your inbox, maybe the spam folder; local: Mailpit at http://localhost:8025) and follow the link. | „Provjeri e-mail", then signed in and verified |
| 2 | A | The city home | „Šta se dešava u Sarajevu" |
| 3 | A | „Prijavi problem", category „Pokvarena javna rasvjeta" | The category selected |
| 4 | A | Take a photo with the phone's camera | A thumbnail with upload progress. The server stores the photo without its metadata (EXIF, including GPS). |
| 5 | A | Allow location, or move the map | A pin and the address |
| 6 | A | Look at the similar reports, then submit. Note the number. | The success screen with `SA-10…` |
| 7 | G | `/sarajevo/mapa` | The new marker in the „Zaprimljeno" style |
| 8 | B | Open the report (`/prijave/<number>`), press „Podržavam", add a comment | „Podrška zajednice: 1" and the comment |
| 9 | O | `/radni-prostor`, then find the number in the queue | „Novo danas" counts it, and the report opens in the triage sheet |
| 10 | O | Verify it | The timeline gains „Potvrđeno" |
| 11 | O | Assign it to the street-lighting service | „Dodijeljeno: Služba za javnu rasvjetu" |
| 12 | O | Status „Radovi u toku", confirm | The timeline gains „Radovi u toku" |
| 13 | A | The bell, or „Aktivnosti" | One unread notification per status change. It opens the report. |
| 14 | O | Add an "after" photo in the status sheet | The evidence thumbnail |
| 15 | O | Status „Riješeno" with a note | Before and after: the citizen's photo in the gallery, the officer's on the „Riješeno" entry |
| 16 | G | `/sarajevo/analitika`, opened once before step 15 and again after it | „Riješeno" is one higher |
| 17 | G | The report page | The whole timeline (Zaprimljeno → Potvrđeno → Radovi u toku → Riješeno) with institution, reasons, photos and times |

Notes:

- The bell polls every 60 seconds while the tab is visible. Opening „Aktivnosti" loads the list at once.
- The phone's location needs https: it works on the hosted demo, not on the local fallback over the network. Moving the map always sets the place.
- Write down how long each part takes in the rehearsal. The automated run proves the steps work, not how long they take to show.

---

## 4. Timing and wake-up

- Render's free service sleeps after 15 minutes without requests. Waking takes about a minute on Render's side, then the start sequence runs again. With Render's 0.1 CPU imitated locally that took about 30 s (`OPERATIONS.md` §2); the real time shows at the first rehearsal on Render, so adjust the numbers below to it.
- Neon's database stops after 5 minutes without queries and starts again on the next one.
- So: open the site at least 5 minutes early, keep a tab active while you wait, and don't leave a long gap between rehearsal and presentation without a reload.
- If the site still doesn't answer after 4 minutes, switch to Plan B (§5) rather than wait.

---

## 5. Offline plan

**Plan B: the local stack on the laptop.** It needs Docker Desktop and the repository with `npm install` done. The seed with `--fresh` empties the local `mojgrad_dev` database first.

```powershell
docker compose up -d
```

```powershell
npm run db:deploy
```

```powershell
npm run db:seed -w @mojgrad/api -- --fresh
```

```powershell
npm run dev
```

Open http://localhost:5173. E-mails arrive in Mailpit at http://localhost:8025, with no internet needed. The demo accounts use the local demo password. Map tiles still come from OpenStreetMap over the internet (a phone hotspot is enough). With no internet at all, start the web app with the blank test tile instead; the map then shows the markers on a plain background:

```powershell
$env:VITE_MAP_TILE_URL = "/test-tiles/blank.png?z={z}&x={x}&y={y}"; npm run dev
```

In Plan B do the report from the laptop: choose a photo file and place the pin on the map (the phone's location doesn't work over plain http).

**Plan C: screenshots.** Capture every major page beforehand and keep the folder on a USB stick:

```powershell
$env:VISUAL_TAG = "presentation"; npx playwright test e2e/visual-capture.spec.ts --project=desktop
```

```powershell
node scripts/visual-contact-sheet.mjs presentation
```

The pictures land in `artifacts/visual/presentation/` with an `index.html`. They come from the test stack, so the maps show the blank test tile.

---

## 6. Audience participation

If people in the room try the app on the same Wi-Fi:

- Set `RATE_LIMIT_IP_FACTOR=10` beforehand (`OPERATIONS.md` §5): 50 registrations per hour from one network instead of 5. Remove it afterwards.
- Verification e-mails go through Brevo: 300 per day on the free plan, and some may land in spam.
- Keep the moderator account (`moderator@demo.mojgrad.local`) signed in somewhere, to hide anything inappropriate at once.
- Afterwards, reset the demo data (§2) if the shared data should not stay.
