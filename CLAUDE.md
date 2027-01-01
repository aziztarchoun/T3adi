# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

T3adi is an open-source community map for reporting dangerous road conditions in Tunisia (flooding, potholes, blocked roads, accidents). Reports expire with time and other drivers can say if the hazard is still there or cleared. The full design rationale and DB schema live in `docs/PROJECT_PLAN.md`.

Follow `docs/brand-guidelines.md` for all design and text (colors, fonts, logo, voice). Don't run `sync-brand-to-tokens.cjs` in this repo.

## Branches

- `main` is live: merging into it publishes the website. `dev` is where work comes together. Never commit to either directly.
- Start every ticket from an up-to-date `dev`, on a branch named `feat/`, `fix/`, `docs/` or `chore/` plus a short description.
- Pull requests go into `dev` and are squashed. Releases go from `dev` to `main` with a merge commit, only when the owner asks.
- Full rules: `CONTRIBUTING.md`.

## Commands

All commands run from the repo root unless noted.

```bash
# Development (run in separate terminals)
npm run dev:api          # Express API on http://localhost:4000
npm run dev:web          # Vite frontend on http://localhost:5173

# Database
npm run db:migrate --workspace=apps/api   # apply new SQL migrations to DATABASE_URL
npm run db:seed --workspace=apps/api      # add sample reports (local databases only)

# Production setup on this computer, at http://localhost:8088 (see deploy/README.md)
npm run prod:local

# Build
npm run build            # builds shared → api → web in order

# Lint / typecheck
npm run lint             # ESLint on all workspaces
npm run typecheck        # tsc --noEmit on all workspaces

# Tests
npm run test             # all workspaces
npm run test --workspace=apps/api   # API tests only

# Format
npm run format           # Prettier write
npm run format:check     # Prettier check (CI)
```

**API tests are integration tests** — they require a live PostgreSQL/PostGIS database (`DATABASE_URL` in `.env`). They start and stop real HTTP servers on random ports via `createApp()`. There are no mocks. Run `docker compose up -d` first.

To run a single test file: `npx vitest run apps/api/src/routes/reports.test.ts`

## Environment

Copy `.env.example` to `.env`. Critical vars:

| Variable            | Purpose                                                  |
| ------------------- | -------------------------------------------------------- |
| `DATABASE_URL`      | Postgres connection (PostGIS required)                   |
| `MODERATOR_TOKEN`   | Bearer token for moderation endpoints                    |
| `ORS_API_KEY`       | OpenRouteService key; falls back to OSRM demo without it |
| `VITE_MAPTILER_KEY` | MapTiler key for vector tiles                            |
| `VITE_API_BASE_URL` | Leave blank locally (Vite proxy handles `/api`)          |

## Architecture

### Monorepo layout

```
packages/shared    Zod schemas + TypeScript types shared by api and web
apps/api           Express backend
apps/web           React + Vite frontend
```

`packages/shared` is built first during `npm run build`. Both apps import it as `@road-safety-map/shared`.

### Backend (`apps/api`)

- **Entry**: `src/index.ts` exports `createApp()` (used in tests) and starts the server when `NODE_ENV !== "test"`.
- **Routes**: `src/routes/` — `reports.ts`, `routes.ts`, `moderation.ts`, `search.ts`
- **Services**: `src/services/` — business logic lives here, routes are thin
- **Database**: `pg` pool in `src/db/client.ts`, raw SQL throughout. Migrations are sequential `.sql` files in `src/db/migrations/` applied once each in filename order and recorded in `schema_migrations`. Never edit one that has been released; add a new file. PostGIS geography columns store coordinates.
- **Auth**: No user accounts yet. Device identity comes from the `X-Device-Token` request header (a UUID the frontend generates and persists). `moderatorAuth.ts` guards moderation routes with `MODERATOR_TOKEN`.
- **Routing**: `src/services/routes.ts` calls ORS or OSRM for route geometry, then scores reports within 150 m of the route. Routing geometry from providers is `[lng, lat]`; the API response converts it to `[lat, lng]`.
- **No photos or free text**: nobody can review them (ADR 0002). Fields that older apps still send are ignored.

### Confidence and freshness

The API returns a level, never a percentage, and the web app writes the words. Severity doesn't affect it. In `services/reports.ts`:

- `contested`: a "cleared" vote or a passage ("I got through") came after the last time someone vouched for the report. Wins over the other two.
- `confirmed`: at least two people vouch for it, counting the reporter.
- `unconfirmed`: the rest.

Routes are scored in `services/routes.ts` by severity × recency × level (confirmed 1.0, unconfirmed 0.7, contested 0.4) × distance. Recency goes from 1 to 0 between the type's `fresh` and `expires` windows (e.g. flooding: fresh 2 h, expires 8 h).

A report is cleared (`status = 'resolved'`) by one "cleared" vote from its reporter, or two from other people since someone last vouched for it. It stays listed for an hour with `clearedAt`, but is not a hazard for routes or drive mode. A "still there" vote, or a new report at the same place within that hour, makes it active again.

A report of the same type within 75 m of one that is still on the map joins it as a "still there" rather than creating a new row.

Answers (votes and passages) need a position within 2 km, which is checked and not stored. The same answer from the same person changes nothing for an hour. All the cases are in `docs/test-plan-answers.md`, with their tests in `routes/answerRules.test.ts`.

### Frontend (`apps/web`)

- **Entry page**: `src/pages/MapPage.tsx` holds nearly all UI state.
- **Map**: `src/components/MapView.tsx` uses MapLibre GL with Supercluster for marker clustering.
- **Data**: `src/hooks/useReports.ts` wraps TanStack Query. It caches the last fetch in `localStorage` as a fallback when offline.
- **Offline queue**: `src/utils/offlineQueue.ts` stores pending reports in `localStorage` and flushes them when the browser goes back online via a `window online` listener registered in `MapPage`.
- **i18n**: `src/i18n/index.ts` — three locales (fr default, ar, en). Arabic triggers RTL (`dir="rtl"` on the root element).
- **API client**: `src/api/reports.ts` and `src/api/search.ts`. In development, Vite proxies `/api` to `localhost:4000`; in production `VITE_API_BASE_URL` is prepended.

### Shared (`packages/shared`)

Exports Zod schemas (`createReportSchema`, `castVoteSchema`, `flagReportSchema`, `routeRiskRequestSchema`) and TypeScript types (`ReportDto`, `RouteRiskDto`, etc.). **Both ends import from here** — do not duplicate type definitions.

@AGENTS.md
