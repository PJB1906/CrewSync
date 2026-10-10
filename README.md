# NeoStats — Collaborative Project Management Platform

Next.js (App Router) + separate Express API + PostgreSQL + Socket.IO realtime. See `ARCHITECTURE.md` for technical choices, data model, security, and integrity notes.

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

# Sample logins created by seed (one per role):
# admin@neostats.local / Admin123! (admin)
# pm@neostats.local / Pm123456! (project_manager)
# member@neostats.local / Member123! (team_member)
# viewer@neostats.local / Viewer123! (viewer)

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
| `backend/.env` | `DATABASE_URL` | Postgres connection, e.g. `postgres://neostats:neostats@localhost:5433/neostats` (host port 5433 avoids clashing with a locally installed PostgreSQL on 5432) |
| `backend/.env` | `JWT_SECRET` | Secret for signing JWTs (required, no default) |
| `backend/.env` | `JWT_EXPIRES_IN` | Token lifetime (default `7d`) |
| `backend/.env` | `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:3000`) |
| `.env.local` | `NEXT_PUBLIC_API_URL` | API base URL exposed to the browser (default `http://localhost:4000`) |

Examples: `.env.example`, `backend/.env.example`, `.env.local.example`.

## Database: migrations + seed

```bash
npm run --prefix backend migrate  # applies backend/db/migrations/*.sql in order, tracked in schema_migrations
npm run --prefix backend seed     # upserts 4 role users + projects + tasks + comments (safe to re-run)
```

Schemas: `backend/db/migrations/001_init.sql` (notes demo), `002_pm_platform.sql` (projects, members, versioned tasks, comments, notifications, activity log). Inspect with any client (psql, pgAdmin, DBeaver, TablePlus):

```bash
# if psql is installed (host port is 5433 — see docker-compose.yml):
psql "postgres://neostats:neostats@localhost:5433/neostats" -c "\dt"
```

## Running tests

```bash
npm run --prefix backend test   # critical validation + authorization rules (node:test, no DB needed)
npm run lint                    # frontend lint
npm run build                   # frontend production build
npm run --prefix backend build  # backend TypeScript build
```

## API reference (separate processes, CORS + Bearer tokens)

Auth: `Authorization: Bearer <token>`. All input validated with Zod on the server; permissions checked in the backend, not just the UI. Errors are JSON `{ error, details?, current? }` with meaningful status codes; the UI shows them via alerts, sign-in redirects on 401, conflict guidance on 409, and retry affordances.

- `GET /api/health` → `{ ok, db }` (503 if DB unreachable)
- `POST /api/auth/register { email, password, name }` → `201 { token, user }` (always `team_member`; 400/409)
- `POST /api/auth/login { email, password }` → `{ token, user }` (400/401; deactivated users rejected)
- `GET /api/users` (admin, paginated) / `POST /api/users` (admin) / `PATCH /api/users/:id` (admin: name, role, `is_active` deactivate)
- `GET /api/projects` (paginated, `?q`) / `POST /api/projects` (admin, PM) / `GET|PATCH /api/projects/:id` / `POST /api/projects/:id/archive` / `DELETE /api/projects/:id` (admin)
- `GET|POST /api/projects/:id/members`, `DELETE /api/projects/:id/members/:userId` (managers, admins)
- `GET /api/projects/:projectId/tasks` (paginated, `?status&assignee`) / `POST` (members+)
- `GET /api/tasks/:id` / `PATCH /api/tasks/:id { ..., version }` → stale version returns **409 + `current`** / `DELETE` (managers, admins)
- `GET|POST /api/tasks/:id/comments`, `DELETE /api/comments/:id` (author or manager)
- `GET /api/projects/:projectId/activity` (paginated activity log)
- `GET /api/notifications` (`?unread=true`), `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`

## Real-time (Socket.IO)

The API also hosts a Socket.IO server (same port, JWT on handshake). Rooms: `project:{id}`, `user:{id}`. Events: `task:created|updated|deleted`, `comment:added|deleted`, `member:changed`, `activity:new`, `notification:new`, `project:created|updated`. The UI joins project rooms on detail pages and refreshes lists live — no manual reload.

## Two-user realtime test

1. Open normal + incognito windows: sign in as `pm@neostats.local` and `member@neostats.local`.
2. Open the same project in both. Create/edit tasks, change status, post comments (try `@member@neostats.local` mentions) — changes appear live in the other window.
3. Concurrency: open the same task in both, save different titles — the second saver gets a 409 conflict banner with the latest state.
4. Permissions: sign in as `viewer@neostats.local` — write operations are rejected by the server (403), not just hidden.

## Project structure

```text
src/app/            Next.js App Router (dashboard, projects, tasks, users, notifications, profile, error/loading/not-found)
src/lib/api.ts      Typed REST client (NEXT_PUBLIC_API_URL, token header, ApiError with 409 current)
src/lib/socket.ts   Socket.IO client singleton + subscription hook
backend/src/        Express API (auth, permissions, validation, realtime, routes)
backend/db/migrations/  SQL migrations (001 notes demo, 002 PM platform; reproducible from scratch)
backend/scripts/    migrate.ts + seed.ts (4 roles, projects, tasks, comments, notifications)
backend/test/       Permission-matrix + optimistic-locking + mention tests (node:test, no DB)
docker-compose.yml  PostgreSQL 15
```
