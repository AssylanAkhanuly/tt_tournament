# tt_tournament

The table-tennis **tournament** app — QR registration, groups, playoff brackets, self-scoring,
live standings and push notifications.

Split out of the SpinCoach repos on 2026-07-13, code **and** infrastructure. `tt_back` /
`tt_front` are now the AI stroke-analysis product; the two share no code, no repo, no Vercel
project and no database.

```
front/   Next.js (App Router): the web app and its API server (app/api, Drizzle + Postgres)
mobile/  Expo (React Native, SDK 57)
```

The Django backend (`back/`) was ported to the Next server and deleted on 2026-11-30
(`MIGRATION.md`); its history is still in git (`git log -- back/`).

## Live

| | where | url |
|---|---|---|
| web + API | Vercel project `tt-tournament`, root directory `front`, functions in `fra1` | https://tt-tournament-one.vercel.app |
| db (production) | Neon `tt-tournament-db` (Vercel Marketplace, fra1) | `DATABASE_URL` on Vercel |
| db (preview, `stage`) | Neon `tt-tournament-db-preview`, a copy of production | `DATABASE_URL` on Vercel |
| files | private Vercel Blob `tt-tournament-media` (previews under `preview/`) | served by `/media/…` |

The old Railway project `tt_tournament` (Django + Postgres) is no longer called by anything.

### Builds are path-filtered

`mobile/` has no deployment — Expo ships binaries through EAS Build, not a web host. The web
deploy is scoped to its own folder: Vercel's ignored-build-step `git diff --quiet HEAD^ HEAD -- .`
(runs inside `front/`). A commit that only touches `mobile/` redeploys nothing.

## mobile/ (Expo)

```bash
cd mobile && npm install && npx expo start        # scan the QR with Expo Go
```

Standalone on purpose: it has its own `package.json` and duplicates the API types in
`mobile/api.ts` rather than importing from `front/lib`. Sharing them means npm workspaces plus
a Metro monorepo config (`watchFolders` / `nodeModulesPaths`), which is a well-known source of
baffling bundler errors — not worth it for one screen. Promote to a shared `packages/api` when
the duplication actually costs something.

`EXPO_PUBLIC_API_URL` selects the backend (see `.env.example`); `api.ts` falls back to
production if it is unset.

**Not done yet: push notifications.** The backend's notifications are in-app only, and the old
Django design was built on **web-push / VAPID**, which does not work in a native app — Expo uses Expo push tokens on top of FCM/APNs.
A real mobile release needs a second notification channel in the backend.

## Layout

| path | what |
|---|---|
| `front/app/api` | API routes (thin), same addresses as the old Django API |
| `front/src/server/<module>` | server rules: auth, rating, tournaments, league, national, scoreboard, files, commands |
| `front/src/server/db/migrations` | SQL migrations (`npm run db:migrate`) |
| `front/app`, `front/src/views` | pages and screens |

## Backup / restore

A verified dump of the tournament database lives **outside any repo** — it holds real player
names and phone numbers, so it must never be committed:

```
C:/apps/backups/tt_tournament/
  tt_tournament_20260714.dump    pg_dump custom format, 1681 rows / 18 tables
  env_stage_tt_back.json         the 38 service env vars (SECRET_KEY, VAPID, Stripe, R2, Modal)
  env_stage_Postgres.json
```

```bash
pg_restore --no-owner --no-privileges --clean --if-exists \
  -d "$DATABASE_URL_UNPOOLED" tt_tournament_20260714.dump
```

## Local dev

```bash
cd front && npm install && npm run db:start   # local Postgres cluster (C:/apps/tt_pgdata, port 5434)
cd front && npm run dev                        # the API is the Next server itself (DATABASE_URL in .env.local)
cd front && npm run manage -- help             # maintenance commands: seeds, role accounts, rating list import
```
