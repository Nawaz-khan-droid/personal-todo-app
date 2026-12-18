<div align="center">

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_5.9-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js_24_LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_4-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas_(AWS_ap--south--1)-4EA94B?style=for-the-badge&logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_6-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Zod](https://img.shields.io/badge/Zod_Strict-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel_Fluid_(bom1)-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Postman](https://img.shields.io/badge/Postman_Collection-FF6C37?style=for-the-badge&logo=postman&logoColor=white)

</div>

# Personal To-Do App

**[Personal To-Do App](https://personal-todo-v2.vercel.app/)** is a full-stack multi-user task management application engineered with React 19, TypeScript, Vite, Tailwind CSS v4, Node.js/Express, and MongoDB Atlas. Every task is strictly scoped to its authenticated owner at the database query boundary, paired with multi-device session revocation, optimistic concurrency control (`409 Conflict`), MongoDB TTL brute-force protection, a day-wise calendar agenda, and atomic account erasure.

---

## Key Features

- **Isolated Multi-User Accounts:** Email and password registration, sign-in, and sign-out with pure JS `bcryptjs` (cost 12) hashing, zero external OAuth dependencies, and strict single-owner data isolation (`404 Not Found` on cross-user task IDs).
- **Multi-Device Sessions & Remember Me:** Stores SHA-256 hashed session identifiers (`jtiHash`) inside MongoDB with TTL auto-cleanup. Signing out revokes only the active device session, while changing a password increments `tokenVersion` and revokes every device atomically.
- **Task Management, Tags & Checklists:** Create, edit, complete/reopen, search, sort, and delete personal tasks with `title`, `description`, `priority` (`none`, `low`, `medium`, `high`), optional `dueAt` timestamps, an `All-day` toggle anchored to local day-end (`23:59:59.999`), tags (up to 5), and checklist steps (`subtasks`, up to 20).
- **Overview Buckets & Day-Wise Calendar:** Live dashboard counters track `Today`, `Pending`, `Upcoming`, `Overdue`, and `Completed` items alongside a **Calendar** view featuring a 7-day interactive strip, grouped Week agenda, and focused Day schedule.
- **Concurrency & Request Cancellation:** Enforces explicit `version` checks in atomic `findOneAndUpdate` mutations (`409 VERSION_CONFLICT` with a non-destructive reload banner in the UI) and cancels stale debounced searches via `AbortController`.
- **Profile, Privacy & Terms, Atomic Erasure:** Update `name` and `email` (with `409` duplicate-email and stale-version checks), rotate passwords, review the `/privacy-terms` tabbed Privacy Policy and Terms of Use, or permanently erase all personal tasks, sessions, and the user record in a single ACID MongoDB transaction (`DELETE /api/profile`).
- **3-Tier Public, Guest & Protected Architecture:** Canonical indexable public routes (`/`, `/about`, `/privacy-terms`) with dynamic metadata, Schema.org JSON-LD, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `site.webmanifest`, separated cleanly from `noindex` guest auth routes (`/login`, `/register`) and protected workspaces (`/dashboard`, `/calendar`, `/profile`).
- **Calm Responsive Workspace:** Things 3 and Linear inspired minimalist design supporting Light and Dark themes (`localStorage` + CSP-safe zero-FOUC pre-paint script), accessible slide-over mobile drawer, Floating Action Button, and `44x44px` minimum touch targets down to `320px` width.

---

## Application Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Public Landing &amp; Interactive Preview</strong><br />
      <img src="docs/screenshots/home-public.png" alt="Public Landing Page" />
    </td>
    <td width="50%">
      <strong>Day-Wise Calendar &amp; Week Agenda</strong><br />
      <img src="docs/screenshots/calendar-agenda.png" alt="Calendar Agenda View" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Desktop Workspace (Light Theme)</strong><br />
      <img src="docs/screenshots/dashboard-light.png" alt="Desktop Light Dashboard" />
    </td>
    <td width="50%">
      <strong>Desktop Workspace (Dark Theme)</strong><br />
      <img src="docs/screenshots/dashboard-dark.png" alt="Desktop Dark Dashboard" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Two-Tab 409 Conflict Recovery Banner</strong><br />
      <img src="docs/screenshots/conflict-banner.png" alt="Two-Tab Optimistic Concurrency Conflict Banner" />
    </td>
    <td width="50%">
      <strong>Profile, Security &amp; Atomic Account Erasure</strong><br />
      <img src="docs/screenshots/profile-security.png" alt="Profile Security and Erasure Settings" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Mobile Workspace &amp; 150-Char URL Wrap (375x812)</strong><br />
      <img src="docs/screenshots/mobile-dashboard.png" alt="Mobile Dashboard Layout" />
    </td>
    <td width="50%">
      <strong>Mobile Navigation Drawer &amp; Backdrop</strong><br />
      <img src="docs/screenshots/mobile-drawer.png" alt="Mobile Slide-Over Navigation Drawer" />
    </td>
  </tr>
</table>

---

## Architecture & How It Works

### System Topology (Vercel Same-Origin Monorepo)

```mermaid
flowchart LR
  Browser["React 19 and Vite SPA (frontend/src)"] -->|"Same-Origin /api with HttpOnly Cookie"| Edge["Vercel Edge Proxy (bom1 Mumbai Region)"]
  Edge -->|"Static Assets and SPA Fallback"| CDN["Vite Build Output (frontend/dist)"]
  Edge -->|"Rewrite /api/* to /api"| Fn["Express 4 Serverless Function (api/index.ts)"]
  Fn -->|"Strict Zod Validation, Auth, and OCC"| Mongo["MongoDB Atlas M0 (Cluster0, ap-south-1)"]
  Mongo --> Users["users"]
  Mongo --> Tasks["tasks"]
  Mongo --> Sessions["sessions (TTL)"]
  Mongo --> Attempts["loginattempts (TTL)"]
```

### Multi-Device Auth, Isolation & Optimistic Locking Flow

```mermaid
sequenceDiagram
  actor UserA as "User A (Tab 1 and Tab 2)"
  participant API as "Express and Zod Boundary"
  participant Auth as "requireAuth (Cookie or Bearer)"
  participant DB as "MongoDB Atlas (Cluster0)"

  UserA->>API: POST /api/auth/login (rememberMe true or false)
  API->>DB: Upsert loginattempts and check 429 TTL lock
  API->>DB: Insert sessions doc (sha256 jti, 24h or 30d expiresAt)
  API-->>UserA: Set-Cookie ptodo_auth (HttpOnly, SameSite=Lax, Secure)

  Note over UserA,DB: Concurrent Two-Tab Edit Race (OCC)
  UserA->>API: Tab 1 PATCH /api/tasks/:id (version 1)
  API->>DB: findOneAndUpdate id, userId, version 1 -> increment version to 2
  DB-->>API: Updated Task (version 2)
  API-->>UserA: 200 OK
  UserA->>API: Tab 2 PATCH /api/tasks/:id/toggle (version 1)
  API->>DB: findOneAndUpdate id, userId, version 1
  DB-->>API: null (owned task exists returns 409, other owner returns 404)
  API-->>UserA: 409 VERSION_CONFLICT (UI renders Reload banner)
```

---

## Project Structure

```text
Personal To-Do App/
├── api/
│   ├── index.ts                      # Vercel Serverless Function ESM entrypoint
│   └── tsconfig.json                 # NodeNext + erasableSyntaxOnly typecheck config
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts                # Fails fast on missing MONGODB_URL or weak JWT_SECRET
│   │   │   └── db.ts                 # Cached M0 pool (maxPoolSize: 5) + Vercel attachDatabasePool
│   │   ├── middleware/               # requestContext, ensureDb, contentType (415), validate, auth, errorHandler
│   │   ├── models/                   # User.ts, Task.ts, Session.ts, LoginAttempt.ts
│   │   ├── routes/                   # auth.routes.ts, profile.routes.ts, task.routes.ts
│   │   ├── scripts/syncIndexes.ts    # Idempotent index sync script for Cluster0
│   │   ├── types/express.d.ts        # Strict Express.Request augmentation
│   │   ├── utils/                    # cookies.ts, crypto.ts, errors.ts
│   │   ├── validators/               # Strict Zod schemas + z.infer DTO types
│   │   ├── app.ts                    # Express app factory with Helmet CSP, CORS guard & static option
│   │   └── server.ts                 # Local/Docker HTTP server listener
│   ├── tests/api.integration.test.ts # Multi-user protocol, concurrency, restart & NoSQL injection suite
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── public/                       # theme-init.js, favicon.svg, favicon.ico, llms.txt, site.webmanifest (robots.txt & sitemap.xml are dynamic)
│   ├── src/
│   │   ├── api/client.ts             # Typed fetch wrapper with AbortController & Retry-After parsing
│   │   ├── components/               # AppShell, AuthLayout, PublicHeader, PublicLayout, CalendarAgendaView, ConfirmModal, TaskItem, TaskModal
│   │   ├── context/                  # AuthContext.tsx, ThemeContext.tsx
│   │   ├── pages/                    # HomePage, AboutPage, PrivacyPage, LoginPage, RegisterPage, DashboardPage, ProfilePage, NotFoundPage
│   │   ├── types/api.ts              # 1:1 request/response DTO contracts matching backend Zod schemas
│   │   ├── utils/                    # dates.ts, seo.ts (dynamic title, canonical, OG/Twitter, JSON-LD)
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json                 # Isolated React strict TypeScript config
│   └── vite.config.ts                # Tailwind CSS v4 + /api dev proxy
├── docs/
│   ├── postman/personal-todo-api.postman_collection.json
│   └── screenshots/                  # Verified Chromium E2E captures
├── scripts/
│   ├── e2e-verify.mjs                # Real-browser multi-user E2E & screenshot runner
│   └── verify-security.mjs           # Automated repo, TS, cookie, CSP, DB & Vercel security gate
├── docker/
│   └── Dockerfile                    # Multi-stage Node 24 Alpine production image
├── .dockerignore
├── .env.example
├── .gitignore
├── .vercelignore
├── docker-compose.yml                # App + MongoDB 8 single-node replica set
├── package.json                      # Root npm workspaces (Node 24.x)
└── vercel.json                       # bom1 region, security headers, /api/(.*) -> /api, SPA fallback
```

---

## Database Collections & Index Strategy

Every query in `backend/` enforces `userId` ownership at the database boundary and eliminates global collection scans:

| Collection | Index Name | Keys & Options | Purpose & Complexity |
| --- | --- | --- | --- |
| `users` | `idx_users_email_unique` | `{ email: 1 }`, `unique: true` | $O(\log n)$ login lookup & atomic duplicate-email `409` detection |
| `sessions` | `idx_sessions_jti_unique` | `{ jtiHash: 1 }`, `unique: true` | $O(\log n)$ active session lookup & single-device `/logout` deletion |
| `sessions` | `idx_sessions_userId` | `{ userId: 1 }` | Fast multi-device purge during password change or account deletion |
| `sessions` | `idx_sessions_ttl` | `{ expiresAt: 1 }`, `expireAfterSeconds: 0` | Automatic MongoDB reaper for expired 24h and 30d sessions |
| `loginattempts` | `idx_login_attempts_key_unique` | `{ key: 1 }`, `unique: true` | Serverless-persistent per-account (`5`) and per-IP (`30`) rate limits |
| `loginattempts` | `idx_login_attempts_ttl` | `{ expiresAt: 1 }`, `expireAfterSeconds: 0` | Auto-expires 15-minute brute-force lockouts |
| `tasks` | `idx_tasks_user_status_due` | `{ userId: 1, status: 1, hasDueDate: -1, dueAt: 1 }` | $O(\log n)$ bucket filters, bounded calendar ranges & null-safe due sorting |
| `tasks` | `idx_tasks_user_priority_status_due` | `{ userId: 1, priority: 1, status: 1, hasDueDate: -1, dueAt: 1 }` | Combined priority + status filter with null-safe due-date sort |
| `tasks` | `idx_tasks_user_priorityRank_due` | `{ userId: 1, priorityRank: -1, hasDueDate: -1, dueAt: 1 }` | $O(\log n)$ sort by logical priority (`high=3 > medium=2 > low=1 > none=0`) |
| `tasks` | `idx_tasks_user_tags` | `{ userId: 1, tags: 1 }` | Fast tag filtering scoped to the authenticated owner |
| `tasks` | `idx_tasks_user_created` | `{ userId: 1, createdAt: -1 }` | Owner-scoped newest-first pagination |

> **Partial-Word Search Note:** Case-insensitive substring searches (`?search=term`) escape regex metacharacters (`escapeRegex`) and always filter by `userId` first via B-tree index, bounding regex evaluation strictly to that single owner's paginated document subset ($O(k)$ per user, where $k$ is the authenticated user's task count).

---

## REST API Endpoints

| Method | Endpoint | Auth | Request Rules & Concurrency | Status Codes |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Reports service & MongoDB connection state | `200` |
| `POST` | `/api/auth/register` | Public | Strict Zod validation; bcrypt hash; `rememberMe` (`24h` vs `30d`) | `201`, `400`, `409`, `415` |
| `POST` | `/api/auth/login` | Public | TTL brute-force lockout (`Retry-After`); sets `ptodo_auth` cookie | `200`, `400`, `401`, `429` |
| `POST` | `/api/auth/logout` | Optional | Deletes current `jtiHash` session only; clears cookie | `200` |
| `GET` | `/api/auth/me` | Required | Validates JWT + MongoDB `Session` + `User.tokenVersion` | `200`, `401` |
| `GET` | `/api/tasks/summary` | Required | Single `$facet` aggregation for overview counts + distinct user tags | `200`, `401` |
| `GET` | `/api/tasks` | Required | Filters (`view`, `priority`, `tag`, `search`, bounded `from`/`to` up to 45d), sorts, pagination | `200`, `400`, `401` |
| `POST` | `/api/tasks` | Required | Forces `userId = req.auth.objectId`; optional `dueAt`, `isAllDay`, `tags`, `subtasks` | `201`, `400`, `401`, `413`, `415` |
| `GET` | `/api/tasks/:id` | Required | Validates 24-hex ObjectId; `{ _id, userId }` scoped lookup | `200`, `400`, `401`, `404` |
| `PATCH` | `/api/tasks/:id` | Required | Atomic `findOneAndUpdate` checking `{ _id, userId, version }` | `200`, `400`, `401`, `404`, `409`, `422` |
| `PATCH` | `/api/tasks/:id/toggle` | Required | Single atomic pipeline flip (`pending <-> completed`) + `version` OCC | `200`, `400`, `401`, `404`, `409` |
| `DELETE` | `/api/tasks/:id` | Required | Scoped `findOneAndDelete({ _id, userId })` | `200`, `400`, `401`, `404` |
| `GET` | `/api/profile` | Required | Returns sanitized `User` DTO (excludes `passwordHash` & `tokenVersion`) | `200`, `401` |
| `PATCH` | `/api/profile` | Required | OCC `version` update; unique email `409` conflict | `200`, `400`, `401`, `409` |
| `PATCH` | `/api/profile/password` | Required | ACID transaction: verifies old password, bumps `tokenVersion`, deletes all user sessions | `200`, `400`, `401`, `422` |
| `DELETE` | `/api/profile` | Required | Requires `currentPassword`; ACID transaction deletes user `tasks`, `sessions`, and `user` | `200`, `400`, `401` |

---

## Environment Variables

Copy [.env.example](.env.example) to `.env` at the repository root and fill in your credentials locally (`.env.example` lists the exact 4 variables required in Vercel Project Settings). Never commit `.env` or share secrets.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URL` | Yes | - | MongoDB Atlas SRV (`mongodb+srv://...`) or local TLS/replica-set URI |
| `MONGODB_DB_NAME` | No | `personal_todo_app` | Target database name passed explicitly to Mongoose |
| `JWT_SECRET` | Yes | - | Minimum 32-char random hex secret (`crypto.randomBytes(64).toString('hex')`) |
| `NODE_ENV` | No | `development` | Enables production `Secure` cookies (on non-localhost), HSTS, and disables `autoIndex` |
| `PORT` | No | `5000` | Local Express HTTP port |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed browser origins (`FRONTEND_ORIGIN` alias supported) |
| `SERVE_STATIC` | No | `false` | Set `true` in Docker/standalone mode (or pass `--serve-static`) to serve `frontend/dist` |
| `TRUST_PROXY` | No | `false` | Set `true` behind reverse proxies to trust `X-Forwarded-Host` (auto-enabled on Vercel) |

---

## Setup & Deployment Guides

### 1. Local Development (npm Workspaces + Node 24 LTS)

```bash
# Install root, backend, and frontend workspace dependencies
npm install

# Sync MongoDB schema & compound/TTL indexes onto Cluster0
npm --workspace=backend run db:sync-indexes

# Option A: Separate dev servers (API :5000 + Vite HMR :5173)
npm run dev:backend
npm run dev:frontend

# Option B: Single-server production-like preview (builds frontend + serves UI & /api on :5000)
npm start
```

### 2. Verification & Quality Gates

```bash
# Strict TypeScript typecheck across backend, frontend, and api/index.ts
npm run typecheck

# Isolated backend API, protocol security, OCC, restart & NoSQL injection suite
npm test

# Frontend TypeScript check + production Vite bundle
npm run build

# Automated secret-leak, cookie, CSP, DB pool, TypeScript & Vercel config audit
npm run verify:security

# Live headless Chromium multi-user E2E suite (personal_todo_app_e2e)
node scripts/e2e-verify.mjs
```

### 3. Docker & MongoDB 8 Replica Set

Run the full containerized stack locally with a single-node MongoDB 8 replica set (supporting multi-document ACID transactions out of the box):

```bash
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))") docker compose up --build
```

Open `http://localhost:5000` once healthy. Stop and remove containers with `docker compose down`.

### 4. Vercel Hobby Serverless Deployment (`bom1`)

1. Import the repository into Vercel with Root Directory `./`, Framework Preset `Other` (`"framework": null` handled automatically via [vercel.json](vercel.json)), and Node.js Version `24.x`.
2. Add the following variables in **Vercel Project Settings -> Environment Variables** (do not set `VERCEL` manually; Vercel injects it automatically):
   - `MONGODB_URL`
   - `MONGODB_DB_NAME=personal_todo_app`
   - `JWT_SECRET` (same 32+ char hex secret rule)
   - `NODE_ENV=production`
3. Ensure **MongoDB Atlas -> Security -> Network Access** allows Vercel serverless outbound connections (`0.0.0.0/0` for dynamic Vercel egress IPs).
4. [vercel.json](vercel.json) pins serverless compute to `bom1` (Mumbai) to co-locate with Atlas `AP_SOUTH_1`, applies HSTS/CSP/frame/nosniff security headers, routes `/api/(.*)` to [api/index.ts](api/index.ts), and falls back non-API paths to `frontend/dist/index.html`.

### 5. Postman Collection

Import [personal-todo-api.postman_collection.json](docs/postman/personal-todo-api.postman_collection.json) into Postman. Register or sign in once so Postman's cookie jar stores `ptodo_auth`, then run the Tasks and Profile folders directly (including pre-configured `409` OCC conflict and `400` NoSQL rejection examples).

---

## References

- [React Documentation](https://react.dev/)
- [TypeScript Erasable Syntax & ESM Guide](https://www.typescriptlang.org/tsconfig/#erasableSyntaxOnly)
- [Express 4 API Reference](https://expressjs.com/en/4x/api.html)
- [Mongoose TypeScript Guide](https://mongoosejs.com/docs/typescript.html)
- [Vercel Fluid Compute & Node.js Runtime](https://vercel.com/docs/functions/runtimes/node-js)
- [Zod Validation Documentation](https://zod.dev/)
