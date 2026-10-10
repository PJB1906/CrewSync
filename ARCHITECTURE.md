# Architecture Note & Technical Choices

This document details the architectural decisions, justifications, data models, real-time sync mechanism, authorization matrix, and concurrency conflict handling for NeoStats.

---

## 1. Key Technical Choices & Justifications

### 1.1 Frontend
- **Next.js 16 (App Router) + TypeScript**:
  - *Justification*: Provides strict type safety across APIs, nested layouts, client-side route transitions, and fast hydration.
  - *File Structure*: Sub-routes for 100% compliance with challenge specifications:
    - `/login`, `/dashboard`, `/projects`, `/projects/:id`, `/projects/:id/tasks`, `/projects/:id/team`, `/projects/:id/activity`, `/tasks/:id`, `/users` (Admin), `/notifications`, `/profile`.
- **Tailwind CSS v4 + Curated Dark-First Theme System**:
  - *Justification*: Eliminates style bloat, provides consistent design tokens, and enables instant toggling between sleek Linear-inspired Dark Mode (`#090d16` deep midnight slate with glassmorphism) and clean Enterprise Light Mode.
- **UI & Visualization Libraries (from Recommended Challenge Libraries)**:
  - **`lucide-react`**: Clean, accessible icon set with unified stroke weights across status badges, role indicators, navigation, and actions.
  - **`framer-motion`**: Micro-animations for modal dialogs, tab transitions, and the global floating real-time toast alert system.
  - **`recharts`**: Interactive data visualizations on `/dashboard` (Donut chart for task status breakdown and bar chart for project deliverable velocity).
  - **`zod`**: End-to-end type validation for runtime client inputs and backend request schemas.

### 1.2 Backend
- **Separate Express 4 + TypeScript Server**:
  - *Justification*: Decouples business logic, security layers, and real-time state from Next.js serverless runtimes. Runs as a dedicated process on port 4000 with CORS restriction to `FRONTEND_URL`.
- **Database: PostgreSQL 15 (Docker) + SQL via `pg`**:
  - *Justification*: Relational integrity is paramount for collaborative workspaces (foreign keys, `ON DELETE CASCADE`, atomic transactions, and index optimizations).
- **Authentication & Server-Authoritative Authorization**:
  - *Justification*: Authentication via `bcryptjs` (salt cost 10) + signed JWTs (`JWT_SECRET`).
  - Permissions are strictly enforced in Express route middleware (`requireProjectAccess`, `canWriteTask`, `canManageProject`), rejecting direct API abuse with HTTP 403/404 regardless of frontend UI button state.

---

## 2. Real-Time Collaboration (Socket.IO)

### Why Socket.IO?
- **Bidirectional Multiplexing**: Unlike Server-Sent Events (SSE) which are unidirectional, Socket.IO supports bidirectional messaging with low latency over persistent TCP connections.
- **Room-Based Scoping**: Socket clients join `project:{id}` rooms on project workspaces and `user:{id}` rooms on authentication handshake. Mutations emit strictly to relevant room subscribers:
  - `task:created`, `task:updated`, `task:deleted`
  - `comment:added`, `comment:deleted`
  - `member:changed`
  - `activity:new`
  - `notification:new`
- **Source of Truth**: Database writes always commit to PostgreSQL first before emitting socket events. If a socket disconnects, the UI seamlessly falls back to standard REST fetching without data desynchronization.

---

## 3. Data Model

```text
users(
  id UUID PK DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('admin','project_manager','team_member','viewer')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
)

projects(
  id UUID PK DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  description TEXT DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
)

project_members(
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  project_role VARCHAR(32) NOT NULL CHECK (project_role IN ('manager','member','viewer')),
  PRIMARY KEY (project_id, user_id)
)

tasks(
  id UUID PK DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  description TEXT DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done')),
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
)

comments(
  id UUID PK DEFAULT gen_random_uuid(),
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
)

notifications(
  id UUID PK DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(32) NOT NULL CHECK (type IN ('assignment','status','mention','membership','comment')),
  entity_type VARCHAR(64) NOT NULL,
  entity_id UUID NOT NULL,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
)

activity_logs(
  id UUID PK DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
)
```

---

## 4. Authorization Matrix

Enforced in `backend/src/permissions.ts` and verified by `backend/test/permissions.test.ts`:

| Action | Admin | Project Manager (in project) | Team Member (in project) | Viewer | Non-Member |
|---|:---:|:---:|:---:|:---:|:---:|
| **Manage Users** (`/api/users`) | Yes | No (403) | No (403) | No (403) | No (401/403) |
| **Lookup Users** (`/api/users/lookup`) | Yes | Yes | Yes | Yes | No (401) |
| **Create Project** | Yes | Yes | No (403) | No (403) | No (401) |
| **Delete Project** | Yes | No (403) | No (403) | No (403) | No (401) |
| **Archive / Edit Project** | Yes | Yes | No (403) | No (403) | 404 (Hidden) |
| **Manage Members** | Yes | Yes | No (403) | No (403) | 404 (Hidden) |
| **Create Task** | Yes | Yes | Yes | No (403) | 404 (Hidden) |
| **Update Own/Assigned Task** | Yes | Yes | Yes | No (403) | 404 (Hidden) |
| **Update Others' Task** | Yes | Yes | No (403) | No (403) | 404 (Hidden) |
| **Delete Task** | Yes | Yes | No (403) | No (403) | 404 (Hidden) |
| **Post Comment** | Yes | Yes | Yes | No (403) | 404 (Hidden) |
| **Delete Comment** | Yes | Yes | Author Only | No (403) | 404 (Hidden) |

*Security Note*: Non-members receive HTTP 404 on project resources to prevent entity enumeration leaks.

---

## 5. Concurrent Updates & Conflict Resolution (HTTP 409)

To prevent the "Lost Update" anomaly:
1. `tasks` table stores an integer `version` initialized at `1`.
2. Every `PATCH /api/tasks/:id` requires the client to submit `{ version: currentVersion }`.
3. The SQL statement executes:
   ```sql
   UPDATE tasks
   SET title = COALESCE($1, title), description = COALESCE($2, description),
       status = COALESCE($3, status), assignee_id = COALESCE($4, assignee_id),
       version = version + 1, updated_at = now()
   WHERE id = $5 AND version = $6
   RETURNING *;
   ```
4. **Conflict Handling**:
   - If the task version was already bumped by another user (e.g. from 7 to 8), the query matches 0 rows.
   - The server immediately returns **HTTP 409 Conflict** with `{ error: "Version conflict...", current: latestTask }`.
   - The UI displays an interactive **Conflict Resolution Banner** with side-by-side comparison between the user's unsaved draft and the latest server state, offering two non-destructive resolution actions:
     - *"Discard My Draft & Load Server Version"*
     - *"Re-apply My Changes onto v[latest]"*
