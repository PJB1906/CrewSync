# NeoStats — Full-Stack Hackathon Build

Next.js (App Router) + separate Express API + PostgreSQL. See `ARCHITECTURE.md` for technical choices, data model, security, and integrity notes.

## Prerequisites

- Node.js 22+ (`node -v`), npm (`npm -v`), Git (`git --version`)
- Docker Desktop **running** (PostgreSQL runs in Docker), or local PostgreSQL 15+
- Two browser sessions for two-user testing (normal + incognito window)

Verify:

```bash
node -v
npm -v
git --version
docker -v
```

## Quick start (local)

```bash
# 1. Install dependencies
npm install
npm install --prefix backend

# 2. Start PostgreSQL (requires Docker Desktop running)
docker compose up -d db

# 3. Configure environment
# Root defaults work for local dev; override if needed:
cp .env.example .env
cp backend/.env.example backend/.env
cp .env.local.example .env.local
# .env files are git-ignored. Never commit secrets.

# 4. Run migrations + seed (reproducible schema + demo data)
npm run --prefix backend migrate
npm run --prefix backend seed

# Sample logins created by seed:
# admin@neostats.local / Admin123!
# user@neostats.local / User1234!

# 5. Start backend (terminal 1) — http://localhost:4000
npm run --prefix backend dev

# 6. Start frontend (terminal 2) — http://localhost:3000
npm run dev
```

Health check: `GET http://localhost:4000/api/health` returns `{ ok: true, db: true }`. The home page also shows API + DB reachability.

## Environment variables

| File | Variable | Purpose |
|------|----------|---------|
| `backend/.env` | `PORT` | API port (default `4000`) |
| `backend/.env` | `DATABASE_URL` | Postgres connection, e.g. `postgres://neostats:neostats@localhost:5432/neostats` |
| `backend/.env` | `JWT_SECRET` | Secret for signing JWTs (required, no default) |
| `backend/.env` | `JWT_EXPIRES_IN` | Token lifetime (default `7d`) |
| `backend/.env` | `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:3000`) |
| `.env.local` | `NEXT_PUBLIC_API_URL` | API base URL exposed to the browser (default `http://localhost:4000`) |

Examples: `.env.example`, `backend/.env.example`, `.env.local.example`.

## Database: migrations + seed

```bash
npm run --prefix backend migrate  # applies backend/db/migrations/*.sql in order, tracked in schema_migrations
npm run --prefix backend seed     # upserts sample users + notes (safe to re-run)
```

Schema: `backend/db/migrations/001_init.sql`. Inspect with any client (psql, pgAdmin, DBeaver, TablePlus):

```bash
# if psql is installed:
psql "postgres://neostats:neostats@localhost:5432/neostats" -c "\dt"
```

## Running tests

```bash
npm run --prefix backend test   # critical validation + authorization rules (node:test, no DB needed)
npm run lint                    # frontend lint
npm run build                   # frontend production build
npm run --prefix backend build  # backend TypeScript build
```

## API reference (separate processes, CORS + Bearer tokens)

- `GET /api/health` → `{ ok, db }` (503 if DB unreachable)
- `POST /api/auth/register { email, password, name }` → `201 { token, user }` (400 validation, 409 duplicate)
- `POST /api/auth/login { email, password }` → `{ token, user }` (400/401)
- `GET /api/notes` (auth) → `{ notes }` (users see own; admin sees all)
- `POST /api/notes { title, content }` (auth) → `201 { note }` (400 validation)
- `DELETE /api/notes/:id` (auth) → `204` (403 not owner, 404 missing)

Auth: `Authorization: Bearer <token>`. All input validated with Zod on the server; permissions checked in the backend, not just the UI. Errors are JSON `{ error, details? }` with meaningful status codes; the UI shows them via alerts, sign-in redirects on 401, and retry affordances.

## Two-user test

1. Open normal + incognito windows.
2. Sign in as `admin@neostats.local` in one, `user@neostats.local` in the other.
3. Create notes in each; confirm users only see/delete their own while admin sees all.

## Project structure

```text
src/app/            Next.js App Router (page, login, dashboard, error, loading, not-found)
src/lib/api.ts      Typed API client (NEXT_PUBLIC_API_URL, token header, ApiError)
backend/src/        Express API (routes, auth, validation, db)
backend/db/migrations/  SQL migrations (reproducible from scratch)
backend/scripts/    migrate.ts + seed.ts
backend/test/       Critical business-logic tests
docker-compose.yml  PostgreSQL 15
```
