# Operations: the hosted demo

How the hosted demo runs, how to put it online and how to look after it. The topology and the reasons for it are in ADR 024 (`ARCHITECTURE.md` §6.2 and §15). Headers and secrets: `SECURITY.md` §9–§10. Backup policy: `DATABASE_DESIGN.md` §14. The presentation day: `PRESENTATION.md`.

| Piece | Where |
|---|---|
| Web app, API and uploaded photos | One Docker web service on Render's free plan (Frankfurt), built from `Dockerfile` through the Blueprint `render.yaml`. One Node process serves `/`, `/api` and `/media` on one origin. |
| Database | Neon's free plan: Postgres 17, Frankfurt, database `mojgrad_demo`. Photos are rows in `media_objects` (`STORAGE_DRIVER=database`). |
| E-mail | Brevo's HTTPS API (`MAIL_DRIVER=brevo`) |
| Map tiles | OpenStreetMap, loaded by the browser directly, with visible attribution |
| Address search | Nominatim through the API's queue (at most 1 request per second, on submit only) |

Nothing here is online until the owner creates the accounts in §1. What has been checked so far, and what can only be checked on the real services, is listed at the end of §1.

---

## 1. Going live

You need the repository on GitHub (pushing needs the owner's OK), free accounts at Neon, Render and Brevo, and optionally the Google OAuth client from the README.

### 1.1 Neon (database)

1. Create a project with Postgres 17 in a Frankfurt region.
2. Create a database named **`mojgrad_demo`**, owned by the project's owner role. The name matters: `npm run demo:reset` and the seed only rebuild a database whose name ends in `_demo`.
3. Copy the owner's connection string for that database **with connection pooling off** (the direct host, without `-pooler` in its name). It ends in `sslmode=require` and may also carry `channel_binding=require`. This is `MIGRATOR_DATABASE_URL`. Migrations and `pg_dump` need the direct connection. Keep the string in a password manager and never commit it.

Don't create other roles. The container creates the runtime role `mojgrad_app` on its first start (§2).

### 1.2 Brevo (e-mail)

1. **Senders**: add the address e-mails come from and confirm the link Brevo sends to it (as for local SMTP in the README).
2. **SMTP & API → API keys**: generate an **API key** (it starts with `xkeysib-`). The SMTP key does not work here: Render's free plan blocks SMTP ports.
3. **Security → Authorised IPs**: Brevo can block API calls from addresses it does not know. Either add Render's outbound addresses (Render lists them for the service's region: open the service, **Connect**, then **Outbound**) or turn the blocking off. While it blocks, the API logs `e-mail delivery NOT ready` at startup (§3).

### 1.3 Google sign-in (optional)

In the existing OAuth client (README, "Sign in with Google"), add the authorised redirect URI `https://<service>.onrender.com/api/v1/auth/google/callback` next to the localhost one. While the consent screen is in *Testing*, only the listed test users can sign in.

### 1.4 Render (web service)

1. In the Render dashboard: **New → Blueprint**, then connect the GitHub repository. Render reads `render.yaml` and proposes the free web service `mojgrad` in Frankfurt.
2. Enter the values marked `sync: false`:

| Variable | Value |
|---|---|
| `MIGRATOR_DATABASE_URL` | The Neon owner connection string (§1.1) |
| `SEED_DEMO_PASSWORD` | The password every demo account gets: at least 12 characters, not the local one from the repository |
| `BREVO_API_KEY` | The API key (§1.2) |
| `MAIL_FROM` | `MojGrad.ba <the verified sender address>` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From the OAuth client. Leave both empty to keep Google sign-in off. |
| `WAQI_TOKEN` | Leave it empty: air quality on a public site needs WAQI's agreement by e-mail first (their terms for non-profits, ARCHITECTURE §11.5). Once they agree, the personal token from `aqicn.org/data-platform/token`. Not in `render.yaml` for this reason. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Optional, for Web Push (ADR 028). Run `npm run push:keys -- --stdout` in your own terminal and add both values under Environment (they are not in `render.yaml`). Leave both empty to keep pushes off. `VAPID_SUBJECT` defaults to the site's https address; set it only to another https page or a mailto: address the project controls, never a personal one. |
| `GEOCODER_USER_AGENT` | Identifies the app to Nominatim, e.g. `MojGrad.ba/1.0 (+https://<service>.onrender.com)`. Never a personal e-mail address. |

   Render generates `MOJGRAD_APP_PASSWORD` itself; nobody needs to know it. `APP_ORIGIN` stays unset: the container uses `RENDER_EXTERNAL_URL` (the `onrender.com` address). Set it only for a custom domain.
3. Create the service. After the first deploy, Render deploys a commit on `main` only once its GitHub checks pass (`autoDeployTrigger: checksPass`), so CI, including the Docker smoke test, gates every deploy. Commits that change only docs, e2e specs or Markdown don't trigger a deploy.

### 1.5 Checks after the first deploy

1. **Logs** (the service's Logs page), in this order: `[prepare] runtime role mojgrad_app created or its password updated`, `[prepare] database mojgrad_demo prepared for mojgrad_app (owner …)`, Prisma applying 4 migrations, the seed summary (`Seeded mojgrad_demo in … ms: 11 cities, …`), `MojGrad.ba API listening` with `"storage":"database"` and `"web":true`, and `e-mail delivery ready`.
2. **Smoke test** from your PC, in Git Bash: `bash scripts/docker-smoke.sh https://<service>.onrender.com`. It ends with `OK: web app, headers, API and demo data`.
3. **Sign in** as `admin@demo.mojgrad.local` with `SEED_DEMO_PASSWORD`, then check the recorded client address (§4).
4. **E-mail**: register with an address you can read. The verification e-mail arrives (check the spam folder too).
5. **Google** (if configured): "Nastavi s Google-om" works, also on a phone.
6. **A report with a photo**: the photo shows (it is served from the database), the map shows tiles with the OpenStreetMap attribution, and the address search finds a street.
7. **First backup** (§6.1).

Checked so far (2026-12-06, `TESTING.md` §4.3e): the Docker image, built from the pinned base image and run locally through the steps of the CI `docker` job against Postgres 17 with a non-superuser owner role (as on Neon), once as is and once with Render's free-plan memory and CPU imitated (§10). Also the restore drill (§6.3) and `npm run demo:reset`, and every CI step on Linux from a clean checkout, with the image built from `git archive` (§7). The CI `docker` job passed on GitHub's runner on 2026-12-06. Not checked until the first real deploy: Render's proxy hop count (§4), the Neon connection string with `channel_binding=require`, role creation on Neon, Brevo's API from Render's addresses, and the real start and wake-up times on Render.

---

## 2. Start sequence and migrations

Render's free plan has no pre-deploy command and no shell, so the container prepares the database itself on every start (`docker/start.sh`):

1. `APP_ORIGIN` falls back to `RENDER_EXTERNAL_URL`.
2. `node dist/prepare.mjs` (source: `apps/api/scripts/prepare-production.ts`) runs as the database owner (`MIGRATOR_DATABASE_URL`):
   - **Runtime role.** If `mojgrad_app` cannot sign in with `MOJGRAD_APP_PASSWORD`, it creates the role or sets that password. It grants data rights only: no DDL, the audit log and status history stay append-only, reports and users cannot be deleted. Statements time out after 15 s, an idle transaction after 10 s. After a restore it repairs the table grants.
   - **Migrations.** If every migration in the image is applied and none has failed, it logs `all 4 migrations already applied; skipped prisma migrate deploy` and does not start the Prisma CLI, which is slow to load on the free plan (§10). Otherwise `prisma migrate deploy` applies the pending migrations, or stops at a failed one (below). `MIGRATE_ON_START=false` skips this step.
   - **Demo data.** With `SEED_DEMO_IF_EMPTY=true`, a database without cities gets the demo data (`--if-empty`), every demo account with `SEED_DEMO_PASSWORD`. A database with data is left alone, without starting the seed (`already has data; skipped the demo seed`).
   - It prints only the runtime role's connection string, which `start.sh` captures. Progress goes to the log.
3. The server starts with the runtime connection string. `start.sh` first removes the owner's connection string, the runtime password and the demo password from its environment (`env -u`), so the running app never holds DDL rights.

Measured locally on 2026-12-06 with the built image against Postgres 17 (`TESTING.md` §4.3e), until `/api/health/ready` answered:

| Start | As is | Render's free plan imitated (`--memory 512m --cpus 0.1`) |
|---|---|---|
| First start (role, 4 migrations, demo seed) | 11 s | 134 s |
| Later start or wake-up (nothing to migrate or seed) | 1.5 s | 32 s |

Docker's CPU limit only imitates Render's 0.1 CPU, and the machine was busy with other work during some runs, so treat these as a rough guide. The real times on Render are measured after the first deploy (§1.5). Before the start step skipped idle work, a later start took 156 s with the limits, most of it in the Prisma CLI finding nothing to apply. What remains is mostly the API loading its modules: 21 to 80 s with the limits across eight runs. Every wake-up from sleep runs the sequence again (§10).

**Migrations must work with the version still serving.** Render keeps the old instance serving until the new one passes the health check (`/api/health`). The new container migrates before that, so the old code briefly runs on the new schema, and keeps running on it if the new version fails to start. So:

- add tables, nullable columns, columns with defaults and indexes freely;
- rename or drop in two deploys: the first stops using the column or table, the next one drops it;
- don't rewrite data into a shape the old code cannot read.

**A failed start.** If `prepare` fails, the container exits, the deploy is marked failed with the `[prepare]` message in its log, and the previous version keeps serving.

- *Database unreachable:* check the Neon project and `MIGRATOR_DATABASE_URL` (a rotated password, §8).
- *A failed migration:* Prisma records it in `_prisma_migrations` and refuses further deploys until it is resolved (error P3009). Undo whatever the migration did partly (Neon SQL editor), mark it rolled back from your PC, then push a corrected migration:

```powershell
$env:MIGRATOR_DATABASE_URL = "<Neon owner URL, pooling off>"
npm exec -w @mojgrad/api -- prisma migrate resolve --rolled-back <migration folder name>
Remove-Item Env:MIGRATOR_DATABASE_URL
```

  The variable from the PowerShell session takes precedence over the local `.env` (Node never overwrites a variable that is already set). To start the service without migrating while you work on it, set `MIGRATE_ON_START=false` in Render, and remove it afterwards.

---

## 3. E-mail (Brevo)

- Render's free plan blocks outbound SMTP ports. The hosted demo therefore sends through Brevo's HTTPS API: `MAIL_DRIVER=brevo`, `BREVO_API_KEY` (an API key, not the SMTP key), and `MAIL_FROM` with a sender verified in Brevo.
- At startup the API calls Brevo's account endpoint and logs `e-mail delivery ready`, or `e-mail delivery NOT ready: check BREVO_API_KEY and Brevo's authorised IPs` with Brevo's reason. The key is never logged.
  - *Invalid or deleted key:* create a new one (§8).
  - *An unrecognised IP address:* Brevo blocked Render's address, and usually e-mails the account owner about it. Authorise the address or turn the blocking off (§1.2). If Render's addresses for the region change, this happens again.
- E-mails are sent after the response (registration and resets don't wait for Brevo). A failed send is logged; the person can ask for the e-mail again.
- The free plan sends 300 e-mails per day. Without a domain of your own (SPF/DKIM records), some inboxes file the messages as spam.
- The demo accounts use `demo.mojgrad.local`, which cannot receive mail. Don't send password resets to them on the hosted demo: the messages bounce.

---

## 4. Client address behind Render's proxy (`TRUST_PROXY`)

The per-network rate limits and the session list need the real client address. Express reads it from `X-Forwarded-For`, trusting `TRUST_PROXY` hops from the right. Render's proxy appends the address it sees, so `1` should be right ([Render community answer](https://community.render.com/t/accessing-client-ips-in-a-node-express-app/36282), [Express behind proxies](https://expressjs.com/en/guide/behind-proxies/)). Check it once after the first deploy, and again if Render changes its network:

1. Sign in on the hosted app from your PC.
2. In Neon's SQL editor (database `mojgrad_demo`):

```sql
SELECT host(ip_address) AS ip, user_agent, created_at FROM sessions ORDER BY created_at DESC LIMIT 3;
```

3. Compare `ip` with your public address (your router's status page or any "what is my IP" page).
   - **The same:** leave `TRUST_PROXY=1`.
   - **A private or provider address** (`10.…`, `172.16.…` to `172.31.…`, `192.168.…`, `100.64.…` to `100.127.…`, or an address of Render's edge network): there is one more proxy. Set `TRUST_PROXY=2`, deploy, sign in again and repeat the check.

Never set it higher than the real number of proxies. Then the client controls the entry Express picks, can claim any address and so escapes the per-network limits (`SECURITY.md` §8).

---

## 5. Events: many people on one network

Everyone on one Wi-Fi shares one public address, so the per-network limits count them together. `RATE_LIMIT_IP_FACTOR` (1 to 50) multiplies exactly these limits:

| Limit per network address | Normal | With `RATE_LIMIT_IP_FACTOR=10` |
|---|---|---|
| Sign-in attempts | 30 per minute | 300 per minute |
| Failed sign-ins | 50 per hour | 500 per hour |
| Registrations | 5 per hour | 50 per hour |
| Password-reset requests | 10 per hour | 100 per hour |
| New reports | 30 per day | 300 per day |

Limits per account and per e-mail address never change, for example 3 password resets per address per hour or 10 new reports per account per day (T-ABUSE-05). The general API limit (`RATE_LIMIT_GLOBAL_PER_MINUTE`, 1200 per address per minute in `render.yaml`) counts API requests only; the web app's files don't count.

Before the event, add `RATE_LIMIT_IP_FACTOR` = `10` in the service's Environment settings and deploy. Remove it afterwards.

---

## 6. Backup and restore

Two layers:

- **Neon's point-in-time restore** brings the database branch back to an earlier moment within the free plan's history window (check in the Neon console how far back it goes before you need it). It is the quickest fix after a bad change.
- **A logical dump** (`pg_dump`, custom format) before every presentation and before risky deploys, kept off the server (your PC plus a second copy elsewhere). Photos are rows in `media_objects`, so the dump contains them.

The commands use the `postgres:17` image that `docker compose` already uses locally. `DEMO_DATABASE_URL` is the same variable as for `npm run demo:reset` (`PRESENTATION.md` §2), deliberately not `MIGRATOR_DATABASE_URL`, which the local `.env` sets.

### 6.1 Take a dump (PowerShell)

```powershell
$env:DEMO_DATABASE_URL = "<Neon owner URL of mojgrad_demo, pooling off>"
New-Item -ItemType Directory -Force "$HOME\mojgrad-backups" | Out-Null
docker run --rm -v "$HOME\mojgrad-backups:/backups" postgres:17 pg_dump $env:DEMO_DATABASE_URL --format=custom --no-owner --no-privileges --exclude-schema=pgboss --exclude-schema=ratelimit --file "/backups/mojgrad-$(Get-Date -Format yyyyMMdd-HHmm).dump"
```

The schemas `pgboss` and `ratelimit` are left out. Their tables belong to `mojgrad_app`, so the owner may not be able to read them, and they hold only the job queue and rate counters, which rebuild themselves. To check a dump, `pg_restore --list` on the file should show a `TABLE DATA public media_objects` line.

### 6.2 Restore

**Point in time:** restore the branch in the Neon console, then restart the service from the Render dashboard. Roles and grants come back as they were at that moment.

**From a dump:** restore into a new, empty database, check it, then switch the service. Keep the old database until the new one works.

1. In Neon, create a database whose name also ends in `_demo` (e.g. `mojgrad2_demo`), owned by the same owner role, and copy its owner connection string (pooling off).
2. Restore the dump into it:

```powershell
$env:RESTORE_DATABASE_URL = "<owner URL of the new database>"
docker run --rm -v "$HOME\mojgrad-backups:/backups" postgres:17 pg_restore --dbname $env:RESTORE_DATABASE_URL --no-owner --no-privileges --exit-on-error /backups/<file>.dump
```

3. In Render, set `MIGRATOR_DATABASE_URL` to the new database and deploy. The start step finds that the runtime role has no rights on the restored tables and repairs them (`table grants for the runtime role repaired`). The migrations are already recorded, and the seed skips the database because it has data.
4. Run the smoke test (§1.5, step 2) and open a report with photos.
5. Delete the old database in Neon once you're sure.

### 6.3 Restore drill (2026-12-06)

Run on a local Postgres 17 container with a non-superuser owner role (as on Neon), using the commands above:

- the dump of the full demo data was 420 KB;
- `pg_restore --no-owner --no-privileges --exit-on-error` into an empty database succeeded;
- the row counts in ten tables matched the source;
- the start step repaired the runtime role's grants, including the append-only and no-delete restrictions;
- the smoke script passed against a server on the restored database.

The drill found one bug, fixed before this record. On a database without the rate-limit table, several limiters created it at the same moment and the server could crash at startup. The table is now created once before the limiters start (`prepareRateLimitStore`, T-ABUSE-06).

---

## 7. Base image and dependencies

- The `Dockerfile` pins `node:24-bookworm-slim` by the digest of its multi-platform index. It was pinned on 2026-12-06 (Node 24.23.0, image built 2026-12-01). Render builds the linux/amd64 image from it. A pinned digest never changes, so the image gets Node and Debian security fixes only when you move the digest forward. Do that when Node 24 or Debian 12 has a security release, and at least monthly. To move it forward (this downloads the image):

```powershell
docker pull node:24-bookworm-slim
docker inspect --format "{{index .RepoDigests 0}}" node:24-bookworm-slim
```

  The second command prints `node@sha256:…`. Put the new digest after `@sha256:` in the Dockerfile's `ARG NODE_IMAGE` line, update the date and Node version in the comment above it, and let the CI `docker` job build and smoke-test the image before Render deploys it.
- npm dependencies stay within the version pins in `CLAUDE.md` and `ARCHITECTURE.md` §5 (for example Prisma 7.10.1, TypeScript 6.0.3, ESLint 9, Leaflet 1.9.4). Run `npm audit --omit=dev` and `npm outdated` monthly. Every update goes through CI, including the Docker job, before it is deployed. One override is in place: `effect` 3.22.6 for Prisma's `@prisma/config` (`SECURITY.md` §14). At each Prisma update, check whether it can go.
- Render builds from the repository, not from your working folder. To build exactly what is committed, in Git Bash: `git archive --format=tar HEAD | docker build -t mojgrad -`. A build from the folder (`docker build .`) also picks up files that git ignores; that once hid two source files that were never committed (`PROGRESS.md`, Phase 13).

---

## 8. Rotating secrets

For each secret: create the new value, put it into Render, deploy, check, then revoke the old one.

| Secret | Steps |
|---|---|
| Neon owner password | Reset the owner role's password in Neon, update `MIGRATOR_DATABASE_URL` in Render (and your local `DEMO_DATABASE_URL`), deploy. The runtime role is not affected. |
| `MOJGRAD_APP_PASSWORD` | Enter a new random value in Render (e.g. `openssl rand -base64 32` in Git Bash) and deploy. The start step notices that the runtime role cannot sign in with it and sets the new password. The old instance's open connections keep working until it stops. |
| `BREVO_API_KEY` | Create a new API key in Brevo, put it into Render, deploy, wait for `e-mail delivery ready` in the log, then delete the old key in Brevo. |
| `GOOGLE_CLIENT_SECRET` | Add a new secret to the OAuth client in the Google Cloud console, put it into Render, deploy, try "Nastavi s Google-om", then disable and delete the old secret. |
| `WAQI_TOKEN` | Request a new token at `aqicn.org/data-platform/token`, replace the value (`.env` locally, Render once deployed), restart, and check that `/api/v1/air-quality/cities/sarajevo` answers with stations. After a leak, also ask WAQI to disable the old token. |
| `VAPID_PRIVATE_KEY` (with `VAPID_PUBLIC_KEY`) | Every browser subscribed with the old public key, so a new pair stops pushes to all of them until each person turns pushes on again in Settings. Rotate only after a leak: `npm run push:keys -- --stdout` in your own terminal, replace both values (`.env` locally, Render once deployed), restart, then delete the old subscriptions, which can no longer receive, so that Settings shows pushes as off: `DELETE FROM push_subscriptions;` (locally in `psql`, on Neon in its SQL editor). Turning pushes on again replaces the browser's old subscription. |
| `SEED_DEMO_PASSWORD` | Used only when seeding. Set the new value in Render (for a future empty database) and rebuild the demo data with it (`PRESENTATION.md` §2), or change the accounts' passwords in the app. |

**Ending every session** (after a leak, or before handing the demo to an audience). In Neon's SQL editor:

```sql
UPDATE sessions SET revoked_at = now(), revoked_reason = 'operator_revoked_all' WHERE revoked_at IS NULL;
```

Everyone, staff and administrators included, has to sign in again. For one account, add `AND user_id = (SELECT id FROM users WHERE email = lower('name@example.org'))`. A Super Admin who suspends an account in the app also ends its sessions.

---

## 9. Incidents

`SECURITY.md` §16 describes the response steps. On the hosted demo they map to these actions:

| Situation | Action |
|---|---|
| Spam or abuse in reports or comments | Moderators hide the content. A Super Admin suspends the accounts, which ends their sessions. |
| A leaked secret | Rotate it (§8). If the database owner or runtime password leaked, also end every session. |
| An account taken over | End that account's sessions (§8), then the owner resets the password through "Zaboravljena lozinka". |
| Errors after a deploy | Roll back to the previous deploy from the service's deploy history in Render. Migrations stay applied, which is why they must work with the older version (§2). |
| Data damaged or deleted | Neon's point-in-time restore, or the latest dump (§6.2) |
| The app must go offline now | Suspend the service in its Render settings, and resume it once fixed. |
| Render or Neon is down | Nothing to fix on our side. For a presentation, use the offline plan (`PRESENTATION.md` §5). |

Copy the relevant log lines from Render while they are still there, and write down what happened, when, and what was done.

---

## 10. Free-plan limits and monitoring

| Limit | Effect | What we do |
|---|---|---|
| Render: 512 MB memory, 0.1 CPU | Everything CPU-bound is slow. Imitated locally (§2): a 12-megapixel photo takes 5 to 9 s to process (0.4 s without the limit), a wake-up runs the start sequence again (about 30 s), and the API uses about 120 MiB of memory at rest. Not measured on Render yet | Enough for a demo; a paid instance is the fix |
| Render: sleeps after 15 minutes without requests, waking takes about a minute | The first visitor waits, and every wake-up runs the start sequence (§2) again | Open the site a few minutes before you need it (`PRESENTATION.md` §1) |
| Render: no persistent disk, no shell, no pre-deploy command | | Photos in Postgres, preparation at start, SQL through Neon's editor |
| Render: monthly free instance hours | A service kept awake all the time uses them up | Don't keep it awake with an uptime pinger |
| Neon: the compute stops after 5 minutes without queries | The first query after a pause waits for it to start | Render's health check (`/api/health`) doesn't touch the database, so it doesn't keep Neon awake |
| Neon: storage cap per project | Photos are rows, so the database grows with uploads | Check the size (below) |
| Brevo: 300 e-mails per day | Beyond that, verification e-mails wait until the next day | Enough for a class; watch Brevo's statistics |

Size check in Neon's SQL editor:

```sql
SELECT pg_size_pretty(pg_database_size(current_database())) AS database,
       (SELECT count(*) FROM media_objects) AS files,
       (SELECT pg_size_pretty(coalesce(sum(octet_length(body)), 0)) FROM media_objects) AS media;
```

Monitoring:

- `GET /api/health` is liveness only (Render's health check). `GET /api/health/ready` also queries the database: use it by hand (the smoke script does), not from a monitor.
- Logs are JSON lines (pino) in Render's log view, with request IDs and secrets redacted. Lines worth knowing: `[prepare] …`, `MojGrad.ba API listening`, `e-mail delivery ready` / `NOT ready`, `background jobs failed to start`.
- No alerting is set up.
