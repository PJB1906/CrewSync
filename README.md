# NeoStats — Collaborative Project Management Platform

A modern, multi-user collaborative project management platform built for the **NeoStats Full Stack Engineering Hackathon**.
Features real-time state synchronization via Socket.IO, optimistic concurrency conflict guards (HTTP 409), server-authoritative role-based access control, interactive Kanban boards, activity audit logs, and data visualizations.

---

## 1. Prerequisites

- Node.js 22+ (`node -v`), npm (`npm -v`), Git (`git --version`)
- Docker Desktop running (PostgreSQL 15 runs in Docker), or local PostgreSQL 15+
- Two browser sessions for two-user testing (normal window + incognito window)

---

## 2. Quick Start (Local Setup)

```bash
# 1. Install dependencies (root frontend and backend)
npm install
npm install --prefix backend

# 2. Start PostgreSQL via Docker (runs on host port 5433 to avoid port 5432 clashes)
docker compose up -d db

# 3. Configure environment variables
# Copy template files if not already present:
cp .env.example .env
cp backend/.env.example backend/.env
cp .env.local.example .env.local

# 4. Run database migrations & seed demo dataset
npm run --prefix backend migrate
npm run --prefix backend seed

# Seeded accounts created for immediate testing:
# - Admin:           admin@neostats.local   / Admin123!
# - Project Manager: pm@neostats.local      / Pm123456!
# - Team Member:     member@neostats.local  / Member123!
# - Viewer:          viewer@neostats.local  / Viewer123!

# 5. Start Backend Server (Terminal 1) — http://localhost:4000
npm run --prefix backend dev

# 6. Start Frontend Web App (Terminal 2) — http://localhost:3000
npm run dev
```

---

## 3. Environment Variables

| File | Variable | Purpose | Default |
|---|---|---|---|
| `backend/.env` | `PORT` | API server port | `4000` |
| `backend/.env` | `DATABASE_URL` | PostgreSQL connection string | `postgres://neostats:neostats@localhost:5433/neostats` |
| `backend/.env` | `JWT_SECRET` | Secret key for JWT signing & socket auth | `change-me-to-a-long-random-string` |
| `backend/.env` | `JWT_EXPIRES_IN` | Token validity duration | `7d` |
| `backend/.env` | `FRONTEND_URL` | Allowed CORS origin | `http://localhost:3000` |
| `.env.local` | `NEXT_PUBLIC_API_URL` | API base URL exposed to browser | `http://localhost:4000` |

---

## 4. Testing & Verification

```bash
# Run backend permission, optimistic concurrency, and validation unit tests
npm run --prefix backend test

# Run frontend ESLint check (clean 0 errors, 0 warnings)
npm run lint

# Build frontend production bundle with Next.js 16 Partial Prerendering
npm run build

# Build backend TypeScript
npm run --prefix backend build
```

---

## 5. Application Architecture & Suggested Pages

All challenge pages are fully implemented and styled:

| Route | Page | Description |
|---|---|---|
| `/` | Landing Overview | Architectural summary, system health pills, 1-click demo persona launcher |
| `/login` | Authentication | Split card login/registration with 1-click demo auto-fillers |
| `/dashboard` | Executive Dashboard | KPI metrics, Recharts task donut chart, project deliverable bar chart, My Tasks list |
| `/projects` | Projects Catalog | Filterable by status (All/Active/Archived), search, new project modal, archive/delete actions |
| `/projects/:id` | Project Hub | Main project overview and unified workspace with tab navigation |
| `/projects/:id/tasks` | Project Tasks | **Dual View**: Interactive Kanban Board (To Do, In Progress, Done) + Table List view |
| `/projects/:id/team` | Team Management | Member roster with global & project roles, user invitation modal via lookup |
| `/projects/:id/activity` | Activity Stream | Live audit trail of project mutations, timestamps, and metadata payloads |
| `/tasks/:id` | Task Workspace | Task editor, version control badge, **Optimistic Concurrency Conflict Dialog (409)**, comments with @mentions |
| `/users` | Admin Control Center | Admin-only user directory: search, role badges, create user modal, edit & deactivate actions |
| `/notifications` | Notification Feed | Real-time alerts for assignments, mentions, status shifts; mark as read |
| `/profile` | Profile & Permissions | User credentials, active session status, detailed role capability breakdown |

---

## 6. Real-Time Collaboration & Concurrency

- **Socket.IO Real-Time Rooms**: Connected clients join `project:{id}` and `user:{id}` rooms. Updates emit immediately on task creation, status changes, assignments, comments, and member roster changes.
- **Optimistic Concurrency Control (HTTP 409)**: Tasks maintain a strict `version` counter. When concurrent updates clash, the server rejects stale submissions with `409 Conflict` and returns the latest server state. The UI guides the user through side-by-side comparison and resolution.
- **Server-Authoritative Authorization**: Global roles (`admin`, `project_manager`, `team_member`, `viewer`) and project-scoped roles (`manager`, `member`, `viewer`) are validated at the Express middleware layer.
