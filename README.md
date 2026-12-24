# TaskFlow — Project & Task Management System

TaskFlow is a full-stack project and task management application built with **Node.js + TypeScript**, **Next.js (App Router) + TypeScript**, **PostgreSQL + Sequelize ORM**, and **RabbitMQ** for asynchronous, fault-tolerant event processing.

---

## Table of Contents

1. [Project Overview & Setup Instructions](#9a-project-setup-instructions)
2. [Installation and Execution Steps](#9b-installation-and-execution-steps)
3. [Environment Variable Configuration](#9c-environment-variable-configuration)
4. [Database Architecture & Relationships](#9d-database-architecture-and-relationships)
5. [Backend Folder Structure & Architectural Decisions](#9e-backend-folder-structure-and-architectural-decisions)
6. [Database Optimization Techniques & Optimized Task Details API](#9f-database-optimization-techniques)
7. [RabbitMQ Message Flow & Failure-Handling Strategy](#9g-rabbitmq-message-flow-and-failure-handling-strategy)
8. [Running with Docker Compose](#9h-running-with-docker-compose)
9. [API Documentation (Swagger / OpenAPI)](#api-documentation)
10. [Demo Accounts & Testing](#demo-accounts--testing)

---

## 9.a. Project Setup Instructions

### Prerequisites
- **Node.js** `>= 20` (tested on Node `v24.12.0`)
- **npm** `>= 10`
- **Docker & Docker Compose** (recommended for PostgreSQL 16 and RabbitMQ 3.13)

### Repository Layout
```
assignment-fullstack-dev/
├── backend/              # Express + TypeScript + Sequelize + RabbitMQ API & worker
├── frontend/             # Next.js (App Router) + TypeScript + Tailwind CSS web app
├── docker-compose.yml    # PostgreSQL + RabbitMQ + optional full-stack app profile
├── .env.example          # Root environment template
└── package.json          # Convenience workspace scripts
```

---

## 9.b. Installation and Execution Steps

1. **Copy environment files**
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

2. **Install dependencies**
   ```bash
   npm run install:all
   ```

3. **Start PostgreSQL and RabbitMQ**
   ```bash
   docker compose up -d postgres rabbitmq
   ```

4. **Run database migrations and seeders**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

5. **Run backend API (and in-process RabbitMQ consumer + due-date scheduler)**
   ```bash
   npm run dev:backend
   ```
   > **Optional standalone worker:** Set `RABBITMQ_RUN_CONSUMER_IN_PROCESS=false` in `backend/.env` and start the consumer independently via:
   > ```bash
   > npm run dev:worker
   > ```

6. **Run frontend dev server**
   ```bash
   npm run dev:frontend
   ```

7. **Open the apps**
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:5000/api/v1`
   - Swagger UI: `http://localhost:5000/api/docs`
   - OpenAPI JSON: `http://localhost:5000/api/docs.json`
   - RabbitMQ Management UI: `http://localhost:15672` (`taskflow_mq` / `taskflow_mq_password`)

---

## 9.c. Environment Variable Configuration

See [`.env.example`](.env.example), [`backend/.env.example`](backend/.env.example), and [`frontend/.env.example`](frontend/.env.example).

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | `development` / `production` / `test` | `development` |
| `PORT` | Backend HTTP port | `5000` |
| `CORS_ORIGIN` | Allowed comma-separated frontend origins | `http://localhost:3000` |
| `LOG_LEVEL` | Winston log level | `debug` |
| `DATABASE_URL` | Full PostgreSQL connection string (overrides individual `POSTGRES_*` vars) | `postgres://taskflow_user:taskflow_password@localhost:5432/taskflow` |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL connection parameters | see `.env.example` |
| `POSTGRES_SSL` | Enable SSL in Sequelize CLI production config (`true`/`false`) | `false` |
| `JWT_SECRET` | Secret for signing JWTs (must be >= 32 chars and non-placeholder in production) | required in prod |
| `JWT_EXPIRES_IN` | JWT TTL | `1d` |
| `SEED_DEMO_DATA` | When `true`, Docker Compose runs `db:seed:all` on boot (keep `false` in production) | `false` |
| `RABBITMQ_URL` | AMQP connection URL | `amqp://taskflow_mq:taskflow_mq_password@localhost:5672` |
| `RABBITMQ_MAX_RETRIES` | Max retry attempts before routing to DLQ | `3` |
| `RABBITMQ_RETRY_DELAY_MS` | Retry queue TTL delay in ms | `5000` |
| `RABBITMQ_RUN_CONSUMER_IN_PROCESS` | Run consumer inside API process (`true`/`false`) | `true` |
| `OUTBOX_POLL_INTERVAL_MS` | Transactional outbox relay polling interval in ms | `2000` |
| `OUTBOX_MAX_ATTEMPTS` | Max publish attempts before marking an outbox event `FAILED` | `10` |
| `DUE_REMINDER_INTERVAL_MS` | Interval for scanning due/overdue tasks | `300000` (5 min) |
| `DUE_REMINDER_WINDOW_HOURS` | Lookahead window for `due_soon` alerts | `24` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional SMTP credentials. If `SMTP_HOST` is blank, emails are logged cleanly in dev mode. | blank |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend public API base URL (uses Next.js `/api/v1` rewrite by default) | `/api/v1` |
| `BACKEND_INTERNAL_URL` | Internal backend URL for Next.js server rewrites | `http://localhost:5000` |

---

## 9.d. Database Architecture and Relationships

PostgreSQL schema managed through Sequelize CLI migrations in `backend/src/infrastructure/database/migrations/`.

| Table | Purpose |
|---|---|
| `users` | Core account credentials, email (unique), and global role (`ADMIN` \| `MEMBER`). |
| `user_profiles` | Extended user profile (`job_title`, `bio`, `avatar_url`, `email_notifications_enabled`). |
| `projects` | Project metadata, status (`ACTIVE` \| `ARCHIVED` \| `COMPLETED`), and creator (`created_by`). |
| `project_members` | Many-to-many join table linking `projects` and `users` with `project_role` (`OWNER` \| `MEMBER`). |
| `tasks` | Tasks scoped to a project with `status`, `priority`, `assignee_id`, `created_by`, and `due_date`. |
| `task_activities` | Append-only audit log recording `action`, `previous_value` (JSONB), `new_value` (JSONB), and actor. |
| `notifications` | In-app notifications generated asynchronously by the RabbitMQ worker (`email_sent_at` tracks email retry completion). |
| `processed_events` | Tracks processed `event_id` values (PK) to enforce consumer idempotency. |
| `outbox_events` | Transactional outbox storing pending domain events atomically with task writes before relay publishing to RabbitMQ. |

### Entity Relationships
- **One-to-One:** `users` `1 ──── 1` `user_profiles` (`user_id` unique FK, `ON DELETE CASCADE`).
- **One-to-Many:**
  - `users` `1 ──── N` `projects` (`created_by`, `ON DELETE RESTRICT`).
  - `projects` `1 ──── N` `tasks` (`project_id`, `ON DELETE CASCADE`).
  - `users` `1 ──── N` `tasks` as assignee (`assignee_id`, `ON DELETE SET NULL`) and creator (`created_by`, `ON DELETE RESTRICT`).
  - `tasks` `1 ──── N` `task_activities` (`task_id`, `ON DELETE CASCADE`).
  - `users` `1 ──── N` `task_activities` (`performed_by`, `ON DELETE RESTRICT`).
  - `users` `1 ──── N` `notifications` (`user_id`, `ON DELETE CASCADE`).
  - `tasks` `1 ──── N` `notifications` (`task_id`, `ON DELETE SET NULL`).
- **Many-to-Many:**
  - `projects` `N ──── M` `users` through `project_members` (`UNIQUE (project_id, user_id)`).

---

## 9.e. Backend Folder Structure and Architectural Decisions

The backend follows a **domain-oriented (DDD-inspired) layered architecture** with explicit dependency injection in `src/container.ts`:

```
backend/src/
├── config/                     # Zod-validated env, Sequelize pool, RabbitMQ conn, Winston logger, Swagger
├── domains/
│   ├── auth/                   # Registration, login, JWT issuance, Zod schemas
│   ├── user/                   # UserEntity, Email value object, IUserRepository, UserService
│   ├── project/                # ProjectEntity (ownership rules), IProjectRepository, ProjectService
│   ├── task/                   # TaskEntity, ITaskRepository, TaskService (diffing + post-commit events)
│   ├── activity/               # TaskActivityDTO, IActivityRepository (audit history)
│   ├── notification/           # NotificationDTO, INotificationRepository, Service, Controller, routes
│   └── dashboard/              # DashboardService, DashboardController, routes
├── infrastructure/
│   ├── database/
│   │   ├── config.cjs          # Sequelize CLI configuration (dev/test/prod)
│   │   ├── models/             # Sequelize models & associations
│   │   ├── migrations/         # Ordered DDL migrations with FKs & indexes
│   │   └── seeders/            # Idempotent demo seed data
│   ├── messaging/
│   │   ├── events.ts           # Typed domain event contracts & EventPublisher interface
│   │   ├── topology.ts         # Exchanges, queues, retry queue (TTL+DLX), DLQ
│   │   ├── outbox.ts           # Transactional outbox store & FOR UPDATE SKIP LOCKED relay
│   │   ├── producer.ts         # Confirm-channel persistent publisher
│   │   ├── consumer.ts         # Manual ACK, retry routing, DLQ, idempotency + email retry tracking
│   │   ├── sanitize.ts         # HTML escaping & email header newline stripping
│   │   ├── email.service.ts    # Nodemailer adapter with dev-mode logging fallback
│   │   └── scheduler.ts        # Due-date / overdue reminder scanner
│   └── worker.ts               # Standalone consumer + outbox relay + scheduler worker entry point
├── shared/
│   ├── errors/                 # Typed AppError hierarchy
│   ├── middleware/             # authenticate, authorizeRoles, Zod validate, errorHandler, requestLogger
│   ├── types/                  # ApiResponse, PaginationMeta, Express Request augmentation
│   └── utils/                  # bcryptjs password hashing, JWT helpers, pagination, LIKE escaping
├── container.ts                # Composition root wiring repositories -> services -> controllers
├── app.ts                      # Express app factory
└── server.ts                   # HTTP server bootstrap & graceful shutdown
```

### Key Architectural Decisions
- **Pure domain boundaries:** Services depend on repository interfaces (`IUserRepository`, `IProjectRepository`, `ITaskRepository`, `IActivityRepository`), `TransactionManager`, and `EventPublisher` — making business rules directly unit-testable without a live database or broker.
- **`bcryptjs` for password hashing:** Pure JavaScript bcrypt implementation avoids fragile native addon builds across Node versions (including Node 24) and Alpine Docker images.
- **Least-privilege registration:** `POST /api/v1/auth/register` always creates `MEMBER` accounts; elevated `ADMIN` privileges cannot be self-assigned.
- **Centralized validation & errors:** Every route validates `body`, `query`, and `params` with Zod before reaching controllers, and all errors serialize through a consistent `{ success: false, error: { code, message, details } }` envelope.
- **Atomic writes + post-commit events:** Multi-table mutations (creating a project + owner membership, creating/updating tasks + writing activity history) execute inside Sequelize transactions. RabbitMQ events are published **only after** the transaction commits.

---

## 9.f. Database Optimization Techniques

### 1. Strategic Indexes
- `users`: unique index on `email`, index on `role`.
- `user_profiles`: unique index on `user_id`.
- `projects`: indexes on `created_by`, `status`, `created_at`, and composite `(status, created_at)`.
- `project_members`: unique composite index on `(project_id, user_id)` (prevents duplicate membership & speeds up access checks) plus index on `user_id` (speeds up "projects for user" lookups).
- `tasks`: indexes on `project_id`, `assignee_id`, `updated_at`, plus composite indexes:
  - `(project_id, status, priority)` for filtered project task listings.
  - `(assignee_id, status)` for user workload queries.
  - `(due_date, status)` for the due-date reminder scanner.
- `task_activities`: composite `(task_id, created_at)` for fast chronological timeline fetching, plus `performed_by` and `action`.
- `notifications`: composite `(user_id, is_read, created_at)` for fast unread counts and inbox pagination, plus `event_id`.
- `processed_events`: primary key on `event_id` for O(log n) idempotency lookups + `processed_at`.
- `outbox_events`: unique index on `event_id` and composite `(status, next_attempt_at, created_at)` for fast `FOR UPDATE SKIP LOCKED` relay polling.

### 2. Query Optimization Practices
- **Explicit `attributes` projection** on every query so unused/sensitive columns (such as `password_hash`) are never fetched over the wire.
- **Database-level filtering, sorting, and pagination** via `limit`/`offset` and parameterized `WHERE`/`ORDER BY` clauses.
- **Correlated scalar subqueries** in `listProjects` for `memberCount` and `taskCount` alongside `distinct: true` so pagination counts remain exact.
- **Grouped aggregation queries** (`COUNT(id) GROUP BY status/priority`) for dashboard and project summaries instead of loading all task rows into memory.
- **Transactions** for all multi-step writes.

### 3. Optimized Task Details API (`GET /api/v1/tasks/:id/details`)
The endpoint fetches a task along with its related project, assigned user, creator, and ordered activity history with each actor's info using **exactly 2 constant SQL queries** regardless of activity count:

1. **Query 1 — Task + single-valued relations (`JOIN`):**
   Selects only required `Task` columns and `LEFT OUTER JOIN`s `project` (`id, name, status, created_by`), `assignee` (`id, name, email`), and `creator` (`id, name, email`).
2. **Query 2 — Activity history (`separate: true`):**
   Instead of joining the 1-to-N `task_activities` table directly (which causes Cartesian product row duplication and bloated payloads), Sequelize issues a single indexed query on `task_activities WHERE task_id = $1 ORDER BY created_at DESC LIMIT 100` (hitting `idx_task_activities_task_created_at`) joined with `actor` (`id, name, email`).

This eliminates both N+1 queries and Cartesian explosion while keeping payload sizes minimal.

---

## 9.g. RabbitMQ Message Flow and Failure-Handling Strategy

### Topology
```
[TaskService] ──(same DB tx)──▶ [outbox_events (PENDING)]
                                       │
                                       ▼ (OutboxRelay: FOR UPDATE SKIP LOCKED + confirm)
[DueReminderScheduler] ────────▶ [Exchange: taskflow.events] (durable topic, task.*)
                                       │
                                       ▼
                        [Queue: taskflow.notifications] (durable, prefetch: 10, manual ACK)
                                       │
                         ┌─────────────┴──────────────────────┐
                         │                                    │
                     [Success]                            [Failure]
                         │                                    │
               processed_events PK check          x-retry-count < MAX_RETRIES?
               + insert notification              ├── YES ──▶ taskflow.events.dlx (task.retry)
               + send email (if email_sent_at     │              ▼
                 is NULL) & set email_sent_at     │           taskflow.notifications.retry
               + channel.ack(msg)                 │           (TTL = RABBITMQ_RETRY_DELAY_MS)
                                                  │              └── expires back to main queue
                                                  │
                                                  └── NO  ──▶ taskflow.events.dlx (task.dead_letter)
                                                                 ▼
                                                              taskflow.notifications.dlq
                                                              (retained for inspection/replay)
```

### Reliability Guarantees
- **Separate producer & consumer:** `producer.ts` publishes typed domain events; `consumer.ts` processes them independently of HTTP requests (either in-process in dev or via the dedicated `worker` service in production/Docker).
- **Post-commit publishing via transactional outbox:** Task domain events are written to `outbox_events` in the same PostgreSQL transaction as the task and activity history. The `OutboxRelay` publishes pending rows with publisher confirms (and a non-blocking flush fires immediately after commit for low latency), so API endpoints respond immediately and events are not lost if RabbitMQ is down or the process restarts.
- **Persistent messages & publisher confirms:** Exchanges and queues are `durable: true`, messages use `persistent: true`, and publishes use a RabbitMQ `ConfirmChannel`.
- **Automatic reconnect & re-subscribe:** On unexpected broker disconnects, `rabbitmq.ts` reconnects with exponential backoff and invokes registered reconnect handlers so consumers automatically re-subscribe without manual restarts.
- **Manual acknowledgment (ACK) & safe email retries:** Messages are acknowledged only after DB writes and email dispatch succeed (or after safe forwarding to retry/DLQ). `notifications.email_sent_at` is set only after SMTP succeeds, so a transient SMTP failure retries email delivery without creating duplicate in-app notifications.
- **Idempotency:** Every event carries an `eventId`. Before creating a notification or sending email, the consumer checks/inserts `eventId` into `processed_events` (PK unique constraint) inside a PostgreSQL transaction. Duplicate deliveries are safely skipped and ACKed.
  - Due-date reminders use deterministic daily keys (`due-reminder:<taskId>:<eventType>:<YYYY-MM-DD>`), ensuring at most one reminder per task per day even if the scheduler runs repeatedly.
- **Email HTML escaping:** All user-supplied fields interpolated into HTML emails are escaped, and CR/LF characters are stripped from email subject lines.

### Replaying Failed Messages / Outbox Events
- **DLQ (`taskflow.notifications.dlq`):** Inspect failed messages in the RabbitMQ Management UI (`http://localhost:15672` → Queues → `taskflow.notifications.dlq` → *Get messages*). After fixing the root cause, use the **Shovel** plugin or republish to `taskflow.events` with the original routing key and `x-retry-count: 0`.
- **Failed outbox rows (`outbox_events`):** After restoring broker connectivity, requeue rows with:
  ```sql
  UPDATE outbox_events
  SET status = 'PENDING', attempts = 0, next_attempt_at = NOW(), last_error = NULL
  WHERE status = 'FAILED';
  ```

---

## 9.h. Running the Application Using Docker Compose

### Option 1: Infrastructure Only (recommended for local dev)
```bash
docker compose up -d postgres rabbitmq
npm run db:migrate && npm run db:seed
npm run dev:backend
npm run dev:frontend
```

### Option 2: Full Stack in Docker (PostgreSQL + RabbitMQ + API + Worker + Frontend)
```bash
cp .env.example .env
# IMPORTANT: set a strong random JWT_SECRET (32+ chars) in .env — Compose refuses to start without it.
# Optionally set SEED_DEMO_DATA=true ONLY for local demos (never in production).
docker compose --profile app up -d --build
```
Services started:
- **Frontend (Next.js standalone):** `http://localhost:3000`
- **Backend API:** `http://localhost:5000/api/v1` (runs migrations on boot; runs seeders only when `SEED_DEMO_DATA=true`)
- **Standalone Worker:** consumes RabbitMQ events independently from the API
- **Swagger UI:** `http://localhost:5000/api/docs`
- **RabbitMQ Management:** `http://localhost:15672`

Stop and remove containers:
```bash
docker compose --profile app down
```

---

## API Documentation

Interactive Swagger / OpenAPI 3.0 documentation is served at:
- `GET /api/docs` (Swagger UI)
- `GET /api/docs.json` (raw OpenAPI JSON spec)

Covers Authentication, Users, Dashboard, Projects, Project Members, Tasks, Optimized Task Details (`GET /api/v1/tasks/:id/details`), Task Activities (`GET /api/v1/tasks/:id/activities`), Admin due-reminder trigger (`POST /api/v1/tasks/trigger-due-reminders`), and Notifications.

---

## Demo Accounts & Testing

> **Production note:** Demo accounts are strictly for local development and evaluation. Never enable `SEED_DEMO_DATA=true` or run `db:seed` in production.

After running `npm run db:seed`, the following demo accounts are available (password for all: **`Password123!`**):

| Role | Name | Email |
|---|---|---|
| `ADMIN` | Admin User | `admin@taskflow.local` |
| `MEMBER` | Alice Johnson | `alice@taskflow.local` |
| `MEMBER` | Bob Smith | `bob@taskflow.local` |
| `MEMBER` | Carol Davis | `carol@taskflow.local` |

### Scripts & Verification
```bash
npm run typecheck      # Strict TypeScript check on backend & frontend
npm run build          # Compile backend (tsc) & frontend (next build)
npm run test:backend   # Run backend unit tests (Node test runner + tsx)
```
