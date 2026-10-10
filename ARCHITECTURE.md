# Architecture Note

## Key technical choices

- **Frontend: Next.js 16 App Router + TypeScript + Tailwind.** File-system routing (`src/app/`), `'use client'` for interactive pages, shared `Nav`, `ApiStatus`, typed REST client (`src/lib/api.ts`) plus Socket.IO client singleton (`src/lib/socket.ts`). Follows `node_modules/next/dist/docs` conventions: `page`/`layout`/`loading`/`error`/`not-found`, `NEXT_PUBLIC_` prefix for browser env.
- **Backend: separate Express 4 + TypeScript process** owning business logic, authorization, and realtime connections. Connected via `NEXT_PUBLIC_API_URL`, CORS restricted to `FRONTEND_URL`, `Authorization: Bearer <JWT>` tokens.
- **Database: PostgreSQL 15 (Docker) + raw SQL via `pg`.** Ordered `.sql` migrations tracked in `schema_migrations`; seed upserts demo data per role.
- **Validation: Zod, server-authoritative.** Frontend does quick UX checks; backend re-validates everything and returns `400 + details`.
- **Auth: bcryptjs + JWT.** Self-registration is fixed to `team_member` (no privilege escalation); admins create privileged users. Deactivated users (`is_active=false`) cannot log in.

## Real-time approach (Socket.IO)

Chose **Socket.IO** over raw WebSockets/SSE: bidirectional events, multiplexed rooms over one connection, reconnects, and JWT auth on handshake — fitting a hackathon demo with project-scoped fan-out. The Socket.IO server shares the Express HTTP server (same port). Clients join `project:{id}` rooms on detail pages and `user:{id}` rooms at connect. Every mutation writes to Postgres first, then emits (`task:created|updated|deleted`, `comment:added|deleted`, `member:changed`, `activity:new`, `notification:new`). REST stays the source of truth; sockets only push refresh triggers + payloads, so a dropped socket degrades to manual refresh, never inconsistency.

## Data model

```text
users(id UUID PK, email UNIQUE, password_hash, name, role[admin|project_manager|team_member|viewer|user], is_active, created_at, updated_at)
projects(id UUID PK, name 1–160, description, status[active|archived], created_by FK, created_at, updated_at)
project_members(project_id FK CASCADE, user_id FK CASCADE, project_role[manager|member|viewer], PK(project_id,user_id))
tasks(id UUID PK, project_id FK CASCADE, title 1–160, description, status[todo|in_progress|done], assignee_id FK SET NULL,
      created_by FK SET NULL, version INT default 1, created_at, updated_at)
comments(id UUID PK, task_id FK CASCADE, author_id FK SET NULL, body 1–5000, created_at)
notifications(id UUID PK, user_id FK CASCADE, type[assignment|status|mention|membership|comment], entity_type, entity_id, project_id FK CASCADE, is_read, created_at)
activity_logs(id UUID PK, user_id FK SET NULL, project_id FK CASCADE, action, entity_type, entity_id, metadata JSONB, created_at)
notes (legacy demo table from phase 1, untouched by 002)
```

`ON DELETE CASCADE` keeps project removal clean; `CHECK` constraints mirror Zod rules at the DB layer.

## Authorization

Global role (JWT) × project membership (`project_members`), enforced in `permissions.ts` + route middleware (`requireProjectAccess`):
- Admin: everything, including user CRUD/deactivate and project delete.
- Manager (project): members, all task ops, assign, status, project edit/archive.
- Member: read project; create tasks; update own created/assigned tasks + status; comment.
- Viewer: read-only (comment POST rejected with 403).
- Non-member: project routes return 404 (no existence leak); direct API abuse without membership is rejected — UI hiding is cosmetic only. Covered by `backend/test/permissions.test.ts`.

## Concurrent updates

Optimistic locking on `tasks.version`: `PATCH /api/tasks/:id` requires the client's `version`; SQL does `UPDATE ... WHERE id AND version` and bumps `version+1`. Mismatch → **409 with the current row**; the task page shows a conflict banner, reloads latest state, and preserves the user's draft for re-apply. Mirrored in unit tests (stale → 409, fresh → 200).

## Security and data integrity

- Secrets in `.env` (git-ignored); `.env.example` files only; no secrets committed.
- bcrypt cost 10; JWT expiry via `JWT_EXPIRES_IN`; socket handshake verifies the same JWT.
- Status semantics: 400 validation, 401 auth, 403 forbidden, 404 hidden non-member resources, 409 version/email conflicts, 503 DB-down; generic 500 handler without stack traces. Helmet, CORS allowlist, 100kb body cap.
- Migrations transactional and re-runnable; seed upserts idempotently.
