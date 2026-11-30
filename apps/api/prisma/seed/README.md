# Demo seed

Fills a development or demo database with **simulated** data so every screen can be tried
without real institutions. Nothing here represents real people, real municipal staff or real
reports. Institutions carry `verification = SIMULATED` and the UI shows a "Simulacija" badge.

```powershell
npm run db:seed -w @mojgrad/api                 # upsert demo data (safe to re-run)
npm run db:seed -w @mojgrad/api -- --fresh      # empty all tables first (only *_dev, *_test, *_e2e databases)
```

The seed connects with `MIGRATOR_DATABASE_URL` and refuses to run with `NODE_ENV=production`
unless `--allow-production-seed` is passed (only for a public demo deployment).

## What it creates

| Data | Notes |
|---|---|
| 11 cities | Grammar forms, approximate centres and coverage boxes (verify against OpenStreetMap before production) |
| Administrative units | Sarajevo's four municipalities with sample local communities; 4–7 local communities in every other city. A representative subset, not an official registry. |
| 17 categories | From `packages/shared/src/catalog/categories.ts` |
| 29 institutions | Generic simulated names, departments, category responsibilities; Sarajevo municipal bodies cover their own units |
| Users | 1 Super Admin, 2 moderators, 14 staff members (memberships), 60 citizens |
| Reports (seed v2) | About 360 demo reports with replayed lifecycles, votes, comments and follows. Skipped when demo reports already exist; use `--fresh` to rebuild. |

## Demo accounts (local development only)

All demo accounts use the domain `demo.mojgrad.local` (not deliverable) and share one test
password, defined as `DEMO_PASSWORD` in `data/people.ts`. These are test values for local
development and demos; never reuse them anywhere else and never seed them into a real
production database.

| Role | E-mail |
|---|---|
| Super Admin | `admin@demo.mojgrad.local` |
| Moderator | `moderator@demo.mojgrad.local`, `moderator2@demo.mojgrad.local` |
| Institution admin (Sarajevo, Gradska uprava) | `mirza.delic@demo.mojgrad.local` |
| Officer (Sarajevo, Gradska uprava) | `lejla.begic@demo.mojgrad.local` |
| Officer (Sarajevo, javna rasvjeta) | `emir.mehic@demo.mojgrad.local` |
| Officer (one per other city) | see `SEED_STAFF` in `data/people.ts` |
| Citizens | e.g. `amra.kurtovic@demo.mojgrad.local`; full list in `SEED_CITIZENS` |

For a real installation create the first administrator with the CLI instead (hidden password
prompt): `npm run admin:create -w @mojgrad/api -- --email you@example.org --name "Ime Prezime"`.
