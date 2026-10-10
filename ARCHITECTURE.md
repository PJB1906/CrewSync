# Architecture Note

## Key technical choices

- **Frontend: Next.js 16 App Router + TypeScript + Tailwind.** File-system routing (`src/app/`), Server Components by default, `'use client'` only for interactive pages (`login`, `dashboard`, `ApiStatus`, `error`). Follows `node_modules/next/dist/docs` conventions: `page`/`layout`/`loading`/`error`/`not-found`, `NEXT_PUBLIC_` prefix for browser env.
- **Backend: separate Express 4 + TypeScript process** (not Next.js Route Handlers), so business logic, authorization, and data access live behind an explicit API boundary. Connected via `NEXT_PUBLIC_API_URL`, CORS restricted to `FRONTEND_URL`, `Authorization: Bearer <JWT>` tokens stored in `localStorage`.
- **Database: PostgreSQL 15 (Docker) + raw SQL via `pg`.** Relational modeling preferred by guidelines; raw SQL keeps queries explicit and reviewable. Migrations are ordered `.sql` files tracked in `schema_migrations`; seed script upserts demo users/notes for fast demos.
- **Validation: Zod on both sides** (server is authoritative). Frontend does quick checks for UX; backend re-validates everything and returns `400 + details`.
- **Auth: bcryptjs password hashing + JWT.** Login/register issue short-lived tokens; `requireAuth`/`requireAdmin` middleware enforces access.

## Data model

```text
users(id UUID PK, email UNIQUE, password_hash, name, role user|admin, created_at)
notes(id UUID PK, user_id FK users.id ON DELETE CASCADE, title 1–120, content <=5000, created_at)
indexes: notes(user_id), notes(created_at DESC)
```

One-to-many users → notes. `ON DELETE CASCADE` preserves referential integrity. `CHECK` constraints enforce title length at the DB layer in addition to Zod.

## Security and data integrity

- Secrets in `.env` (git-ignored); `.env.example` files document every variable; no secrets committed.
- Passwords never stored in cleartext (bcrypt, cost 10); JWT secret required at runtime; tokens expire (`JWT_EXPIRES_IN`).
- Server-enforced rules: Zod validation, `401` for missing/invalid tokens, `403` for cross-user deletes, `404` for missing rows, `409` for duplicate email, `503` for DB-down health. Central error handler returns generic `500` without stack traces.
- Helmet headers, CORS allowlist, `express.json({ limit: "100kb" })` body cap.
- Migrations are transactional (`BEGIN/COMMIT/ROLLBACK`) and idempotent (`IF NOT EXISTS` + migration ledger); seed uses upserts and is safe to re-run.
- UI never trusts itself: dashboard handles `401` by redirecting to login, shows server error messages, and offers retry; `error.tsx`/`loading.tsx`/`not-found.tsx` cover failure states.
