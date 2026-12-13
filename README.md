# MojGrad.ba

> „Bolji grad počinje od nas."

Civic-tech platform for cities in Bosnia and Herzegovina. Citizens report urban problems with a photo and a map location, support existing reports, and follow a transparent lifecycle. The responsible institutions work through the reports in a dedicated workspace.

- Product specification: [`PROJECT_SPEC.md`](PROJECT_SPEC.md)
- Architecture and design: [`docs/`](docs/) (start with [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md))
- Status and plan: [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md)
- Hosting and operations: [`docs/OPERATIONS.md`](docs/OPERATIONS.md); presentation day: [`docs/PRESENTATION.md`](docs/PRESENTATION.md)

## Stack

React 19 · TypeScript 6 · Vite 8 · Tailwind CSS 4 · shadcn/ui (Radix) · React Router 8 · TanStack Query 5 · Leaflet. API: Node.js 24 · Express 5 · Prisma 7 · PostgreSQL 17 · zod 4. Exact versions and why they are pinned: [`docs/ARCHITECTURE.md` §5](docs/ARCHITECTURE.md).

## Requirements

- Node.js **24** (`.nvmrc`), npm 11
- Docker Desktop (for PostgreSQL and Mailpit)

## Getting started

```bash
cp .env.example .env          # then adjust passwords if you like (development values only)
docker compose up -d          # PostgreSQL 17 on localhost:5433, Mailpit on :8025 / :1025
npm install
npm run db:deploy             # apply database migrations
npm run dev                   # API on :4000, web app on http://localhost:5173
```

Useful URLs in development:

| URL | What |
|---|---|
| http://localhost:5173 | Web app (proxies `/api` and `/media` to the API) |
| http://localhost:4000/api/health | API liveness |
| http://localhost:4000/api/docs | Swagger UI (OpenAPI generated from code) |
| http://localhost:8025 | Mailpit inbox (verification and reset e-mails) |

PostgreSQL runs on host port **5433**, so it doesn't clash with other local Postgres instances on 5432.

**On a phone (same Wi-Fi):** let Vite listen on the network (`npx vite --host` in `apps/web`, or `server.host` in `apps/web/vite.config.ts`) and open `http://<PC address>:5173`. Sign-in with e-mail and password works there in development (the origin check accepts local-network addresses only when `NODE_ENV=development`, `docs/SECURITY.md` §4). Plain http on a network address is not a secure context, so the browser blocks location and the installable app there, links in e-mails point to `APP_ORIGIN` (localhost), and Google sign-in needs localhost (below). All of that works once the app is hosted on https.

### E-mail to real inboxes

Out of the box every e-mail (verification, password reset) lands in Mailpit at http://localhost:8025 and nowhere else, and the API says so in its log at startup. Mailpit keeps messages only while it runs (no database file is configured), so they are gone after its container restarts. To reach real addresses, give the API an SMTP account in `.env` (never commit it) with one of the two options below, then restart `npm run dev`. The API log then says `e-mail delivery ready`, or `e-mail delivery NOT ready` with the SMTP error code. An account registered before that is still unverified: sign in and press „Pošalji link ponovo" in the yellow bar.

**Gmail (quickest on localhost).** E-mails go out from your own Gmail address, which recipients see.

1. Turn on 2-Step Verification for the Google account; app passwords need it.
2. Create an app password (Google account → Security → App passwords, `myaccount.google.com/apppasswords`). Google revokes it when the account's password changes.
3. In `.env`, set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=<your Gmail address>`, `SMTP_PASSWORD=<the 16-character app password, without spaces>` and `MAIL_FROM="MojGrad.ba <your Gmail address>"`.

**Brevo** (the owner's choice on 2026-12-05, ADR 021; free, 300 e-mails a day):

1. Create a free account at brevo.com.
2. **Senders, domains & dedicated IPs → Senders**: add the address e-mails should come from and confirm the link Brevo sends to it.
3. **SMTP & API → SMTP**: note the SMTP login and generate an SMTP key.
4. In `.env`, set `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=<SMTP login>`, `SMTP_PASSWORD=<SMTP key>` and `MAIL_FROM="MojGrad.ba <your verified address>"` (template in `.env.example`).

Without your own domain (SPF/DKIM records), some providers may file messages sent through Brevo under spam. Check that folder when testing. With a login set, the API insists on TLS (STARTTLS on 587), so the password never travels in plain text.

**Trying both sides without e-mail.** `npm run accounts:test` adds two verified accounts to the local `*_dev` database: `gradjanin@test.mojgrad.local` (a citizen of Sarajevo) and `opcina@test.mojgrad.local` (administrator of the simulated Općinske službe — Centar, so the workspace). Their password is the local demo password (`apps/api/prisma/seed/README.md`). Run it again after `npm run db:seed -- --fresh`.

The hosted demo cannot use SMTP (Render's free plan blocks SMTP ports). It sends through Brevo's HTTPS API instead: `MAIL_DRIVER=brevo` with an API key (`BREVO_API_KEY`, not the SMTP key). Setup: [`docs/OPERATIONS.md`](docs/OPERATIONS.md) §1.2 and §3.

### Sign in with Google

"Nastavi s Google-om" appears on the sign-in and registration pages once a Google OAuth client is configured:

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project, then **APIs & Services → OAuth consent screen**: user type *External*, app name *MojGrad.ba*, your support e-mail; scopes `openid`, `email`, `profile`. While the app is in *Testing*, add the Google accounts that may sign in as test users.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type *Web application*. Authorized redirect URI: `http://localhost:5173/api/v1/auth/google/callback` (for a hosted copy: `<APP_ORIGIN>/api/v1/auth/google/callback`).
3. Put the client ID and secret into `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (never commit them) and restart `npm run dev`.

In development, use Google at **http://localhost:5173**. Google allows plain http only for `localhost` and accepts no raw IP addresses in redirect URIs, so it cannot work through `127.0.0.1` or a network address (a phone on the same Wi-Fi); on phones it works once the app runs on an https domain, such as the hosted demo ([`docs/OPERATIONS.md`](docs/OPERATIONS.md) §1.3). In development builds the sign-in page says so, or says that the client is not configured yet, where the button would be.

A new person picks a nickname after Google (suggested from their name, e.g. "Amra K."); the same e-mail as an existing account signs in to that account. How it works and what is stored: `docs/SECURITY.md` §3.7.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | API (tsx watch) + web (Vite) together |
| `npm run build` | Production builds (`apps/api/dist`, `apps/web/dist`) |
| `npm run lint` / `npm run typecheck` | ESLint 9 / TypeScript strict |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:integration` | API integration tests against the `mojgrad_test` database |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run db:migrate` | Create and apply a migration in development (`prisma migrate dev`) |
| `npm run db:deploy` | Apply pending migrations (non-destructive) |
| `npm run db:seed` | Load demo data |
| `npm run demo:reset` | Rebuild the hosted demo's data (a `*_demo` database only; [`docs/PRESENTATION.md`](docs/PRESENTATION.md) §2) |
| `npm run openapi` | Write `apps/api/openapi.json` |

## Database roles

`docker/postgres/init` creates two roles. **mojgrad_migrator** owns the schema and runs migrations and seeds. **mojgrad_app** is the runtime role, limited to data changes (no DDL, no deleting reports, no editing the audit log). It creates `mojgrad_dev`, `mojgrad_test` and `mojgrad_e2e`. Details: [`docs/DATABASE_DESIGN.md` §12](docs/DATABASE_DESIGN.md).

## Demo data

Demo data is simulated and labelled as such in the UI: reports, institutions and their activity, and news. No real institution or person is represented. Accounts and options: [`apps/api/prisma/seed/README.md`](apps/api/prisma/seed/README.md).

## Hosted demo

The production image (`Dockerfile`) runs the API, the web app and the uploaded photos in one Node process on one origin. The Blueprint `render.yaml` deploys it to Render's free plan, with a Neon Postgres database. Photos are stored in the database because the free plan has no disk, and e-mail goes through Brevo's HTTPS API (ADR 024 in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)). On every start the container creates the least-privilege runtime role if needed, applies migrations and, on an empty database, loads the demo data with a password set in Render (never the one in this repository).

Going live needs accounts at Neon, Render and Brevo and the repository on GitHub. Steps, checks, backups, secret rotation and incidents: [`docs/OPERATIONS.md`](docs/OPERATIONS.md). Before deploying a change, CI builds the image and smoke-tests it against Postgres 17 (`scripts/docker-smoke.sh`).
