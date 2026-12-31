# Distributed Job Platform

A job queue and execution platform in the style of Celery, BullMQ, and SQS. It accepts jobs over a REST API, persists them in Postgres as the source of truth, dispatches them through BullMQ, and runs them on horizontally scalable workers with leases, heartbeats, automatic retries, dead-letter handling, and recurring schedules.


---

## Features

- **Durable job storage.** Postgres holds every job's state. Redis and BullMQ are the transport, not the record.
- **Lease-based execution.** Workers claim jobs with a lease, renew it with a heartbeat, and lose it if they die.
- **Automatic recovery.** A reaper requeues jobs whose lease expired and marks workers offline after a stale heartbeat.
- **Retries with backoff.** Failed jobs retry with jittered exponential backoff up to `maxAttempts`, then move to a dead-letter state.
- **Dead-letter management.** Admins can retry or cancel dead jobs from the API or the dashboard.
- **Idempotent creation.** Clients can send an `idempotencyKey`, scoped per tenant, so retried requests don't create duplicate jobs.
- **Scheduled and recurring jobs.** One-off jobs can run at a future time. Recurring schedules fire on an interval.
- **Multi-tenant isolation.** Users only see their own tenant's jobs. Admins see everything.
- **Capability-based routing.** Each worker declares which job types it can run. Jobs it can't run are released back to the queue.
- **Live dashboard.** A React UI shows queue depth, workers, dead letters, and per-job event timelines, with live updates over Server-Sent Events.
- **Event history.** Every state change is written to a transactional outbox and published to Kafka.

---

## Architecture

```mermaid
flowchart LR
    Client[Web UI / API client] -->|REST + JWT| API[job-service]
    API -->|write job + outbox row<br/>in one transaction| PG[(PostgreSQL)]
    API -->|enqueue| Redis[(Redis / BullMQ)]

    Outbox[Outbox publisher<br/>in job-service] -->|poll unpublished rows| PG
    Outbox -->|at-least-once| Kafka[(Kafka<br/>job.events, worker.events)]

    Redis -->|dispatch| Worker[worker × N]
    Worker -->|claim, heartbeat,<br/>complete, fail| PG
    Worker -->|progress, results| PG

    Scheduler[scheduler] -->|promote due jobs,<br/>fire recurring schedules| PG
    Scheduler -->|enqueue| Redis

    Reaper[reaper] -->|requeue expired leases,<br/>mark stale workers offline| PG
    Reaper -->|re-enqueue stranded QUEUED jobs| Redis
```

The system is split into four services that share one codebase and one database:

| Service | Responsibility |
|---|---|
| `job-service` | REST API, authentication, rate limiting, admin endpoints, SSE stream, outbox publisher |
| `worker` | Claims jobs from BullMQ, runs processors, renews leases, reports progress |
| `scheduler` | Promotes `SCHEDULED` jobs when due and fires recurring schedules |
| `reaper` | Recovers jobs with expired leases and marks silent workers offline |

Shared code lives in `packages/`: the Prisma schema and client (`database`), event and topic definitions (`shared-events`, `shared-kafka`), domain types (`shared-types`), and helpers like error classes and priority mapping (`shared-utils`).

### Job lifecycle

```mermaid
stateDiagram-v2
    [*] --> QUEUED: created now
    [*] --> SCHEDULED: created with future scheduledAt
    SCHEDULED --> QUEUED: scheduler promotes
    QUEUED --> RUNNING: worker claims (lease)
    RUNNING --> COMPLETED: processor succeeds
    RUNNING --> FAILED: processor throws
    RUNNING --> QUEUED: lease expired (reaper)
    FAILED --> RETRYING: attempts remain
    FAILED --> DEAD: attempts exhausted
    RETRYING --> QUEUED: after backoff
    DEAD --> QUEUED: admin retry
    QUEUED --> CANCELLED: cancel
    RUNNING --> CANCELLED: cancel
    DEAD --> CANCELLED: admin cancel
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Allowed transitions are declared in one place (`apps/job-service/src/modules/job/job.state-machine.ts`). Every transition is a conditional `UPDATE ... WHERE status IN (...)`, so two actors racing on the same job can't both succeed.

---

## Key design decisions

**Postgres is the source of truth; BullMQ is transport.** Job state, attempts, and leases live in Postgres. BullMQ only carries "go look at job X." This means a lost Redis message or a flushed Redis instance can't lose a job. The reaper's stranded-job sweep re-enqueues anything stuck in `QUEUED`.

**Transactional outbox for events.** The job row and its event row are written in the same transaction, and a poller publishes outbox rows to Kafka. This avoids the dual-write problem, where the database commits but the Kafka publish fails, or the reverse.

**Retries live in the domain, not in BullMQ.** Workers enqueue with `attempts: 1`. Attempt counts, backoff, and dead-lettering are handled by the lifecycle service, so the database stays authoritative about how many times a job has run.

**Leases instead of locks.** A worker holds a job for `LEASE_MS` and renews it at a third of that interval. If a worker crashes, the lease expires and the reaper recovers the job after a short grace period. The grace period avoids stealing a job from a worker that is only slow to renew.

**Optimistic claims.** `claim` runs `UPDATE ... WHERE status IN ('QUEUED','RETRYING')` and only one worker sees a row count of 1. An integration test runs twenty concurrent claims and asserts exactly one winner.

**Tenant-scoped idempotency.** The unique constraint is `(tenantId, idempotencyKey)`, so two tenants can use the same key without colliding.

**Rate limits keyed by tenant, not body.** Job creation is limited per authenticated tenant. Keying on a request-body field would let a client rotate names to bypass the limit.

**Stateless API tokens with rotating refresh tokens.** Access tokens are short-lived JWTs (15 minutes). Refresh tokens are opaque, stored as SHA-256 hashes, and rotated on every use. Reusing a rotated token revokes the whole family, which signals likely theft.

---

## Tech stack

- **Runtime:** Node.js 20, TypeScript (strict), Express 4
- **Data:** PostgreSQL 15, Prisma 7 with the `pg` adapter
- **Queue:** Redis with BullMQ 5
- **Events:** Kafka (KafkaJS), Confluent images for local development
- **Auth:** `jose` (HS256 JWT), `@node-rs/argon2` for password hashing
- **Validation:** Zod
- **Observability:** Pino logs, Prometheus metrics at `/metrics`, health and readiness probes at `/health` and `/ready`
- **Frontend:** React 19, Vite, TanStack Query, Tailwind CSS 4
- **Testing:** Vitest

---

## Getting started

### Prerequisites

- Docker and Docker Compose
- Node.js 20 or newer
- npm

### 1. Clone and install

```bash
git clone https://github.com/dndmein-rgb/Job_Scheduler.git
cd Job_Scheduler
npm ci
```

### 2. Start infrastructure

```bash
docker compose up -d postgres redis zookeeper kafka kafka-ui
```

| Service | Host port | Notes |
|---|---|---|
| PostgreSQL | `5435` | user/password `jobplatform` |
| Redis | `6381` | password `jobplatform`, RedisInsight on `8002` |
| Kafka | `9096` | Kafka UI on `8084` |
| pgAdmin | `8085` | optional |

### 3. Configure environment

```bash
cp .env.example .env
cp apps/job-service/.env.example apps/job-service/.env
cp apps/worker/.env.example apps/worker/.env
cp apps/scheduler/.env.example apps/scheduler/.env
cp apps/reaper/.env.example apps/reaper/.env
cp apps/web/.env.example apps/web/.env
cp packages/database/.env.example packages/database/.env
```

Generate a JWT secret (at least 32 characters) and put it in `.env` and `apps/job-service/.env`:

```bash
openssl rand -base64 48
```

### 4. Migrate and seed

```bash
npm run db:migrate
SEED_PASSWORD='choose-a-long-password' npm run seed -w @job-platform/database
```

The seed creates one verified admin account, `admin.a@example.com`. All other accounts sign up and verify by email.

### 5. Run the services

Each service runs in its own terminal:

```bash
npm run dev:job-service   # API on :3010
npm run dev:worker
npm run dev:scheduler
npm run dev:reaper
npm run dev -w @job-platform/web   # dashboard on :5173
```

Or run the whole backend in containers:

```bash
JWT_SECRET=... docker compose up --build
```

Open `http://localhost:5173`, sign in, and create a job from **Create job**.

### Email verification in development

The default mailer writes emails to the log instead of sending them. To verify a new account locally, copy the link from the `job-service` log output.

---

## Using the API

All endpoints under `/jobs`, `/workers`, and `/admin` require a `Bearer` token. Responses use a common envelope: `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message" } }`.

```bash
# Sign up, verify (use the link from the logs), then log in
curl -X POST localhost:3010/auth/signup -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"a-long-password"}'

curl -X POST localhost:3010/auth/login -H 'Content-Type: application/json' \
  -c cookies.txt -d '{"email":"you@example.com","password":"a-long-password"}'
# => { "data": { "token": "...", "expiresIn": 900 } }

# Create a job with an idempotency key
curl -X POST localhost:3010/jobs \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{
        "type": "SEND_EMAIL",
        "priority": "HIGH",
        "payload": { "to": "user@example.com", "subject": "Hello" },
        "idempotencyKey": "welcome-email-42"
      }'

# Schedule a job for later
curl -X POST localhost:3010/jobs -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"GENERATE_REPORT","payload":{"format":"csv"},"scheduledAt":"2027-01-15T09:00:00Z"}'
```

### Main endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/auth/signup`, `/auth/verify-email`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Account lifecycle |
| `GET` | `/auth/me` | Current user |
| `POST` | `/jobs` | Create a job (rate limited per tenant) |
| `GET` | `/jobs` | List jobs, filter by `status`, `type`, `page`, `limit` |
| `GET` | `/jobs/:id` | Job detail |
| `GET` | `/jobs/:id/events` | Ordered event history |
| `GET` | `/jobs/:id/report` | Download a `GENERATE_REPORT` output |
| `POST` | `/jobs/:id/cancel`, `/jobs/:id/retry` | Cancel or retry |
| `GET` | `/workers`, `/workers/:id`, `/workers/:id/detail` | Worker status and activity |
| `GET` | `/admin/stats`, `/admin/queues`, `/admin/outbox-stats`, `/admin/tenants` | Operational counts |
| `GET` | `/admin/stream` | Server-Sent Events snapshot every 2 seconds |
| `GET` | `/admin/dead-jobs`, `POST /admin/dead-jobs/:id/retry`, `POST /admin/dead-jobs/:id/cancel` | Dead-letter management |
| `GET`, `POST`, `PATCH`, `DELETE` | `/admin/schedules` | Recurring schedules |
| `GET`, `PATCH` | `/admin/users`, `/admin/users/:id/role` | User management |
| `GET` | `/health`, `/ready`, `/metrics` | Probes and Prometheus metrics |

### Job types

| Type | What it does | Who can create it |
|---|---|---|
| `SEND_EMAIL` | Logs a simulated email (`fail@example.com` simulates a failure) | Any user |
| `GENERATE_REPORT` | Writes a CSV or JSON export of the tenant's jobs | Any user |
| `PROCESS_WEBHOOK` | POSTs a body to an HTTPS URL with a 5-second timeout | Any user |
| `CLEANUP` | Deletes the tenant's completed jobs older than N days | Admins only |

---

## Testing

```bash
npm test                 # unit tests (apps/** and packages/**)
```

Integration tests need Postgres and Redis running and `DATABASE_URL` / `REDIS_URL` set:

```bash
npx vitest run --config vitest.integration.config.ts
```

Test coverage focuses on the failure paths that are easiest to get wrong:

- **Claim races:** 20 concurrent claims on one job produce exactly one winner.
- **Re-enqueue behavior:** a retry runs after the first run completes, and the same state version collapses to one BullMQ job.
- **Unroutable jobs:** a job with no processor fails permanently instead of looping; a job the worker lacks capability for is released with a delay.
- **Reaper:** stranded `QUEUED` jobs are re-enqueued, and one failed enqueue doesn't stop the sweep.
- **Scheduler:** promoted jobs keep their priority.
- **Schema validation:** unknown job types are rejected at the API.

### Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`:

- **Every PR:** lint, typecheck, unit tests.
- **Pushes to `main`:** integration tests against Postgres and Redis service containers, after migrations are applied.

---

## Project structure

```
apps/
  job-service/   REST API, auth, admin, SSE, outbox publisher
  worker/        BullMQ consumer, processors, lease heartbeat
  scheduler/     Due-job promotion, recurring schedules
  reaper/        Lease recovery, stale-worker detection
  web/           React dashboard
packages/
  database/      Prisma schema, migrations, client factory
  shared-types/  Domain enums and types
  shared-events/ Event type constants and payload shapes
  shared-kafka/  Kafka client, producer, consumer, topic names
  shared-utils/  Errors, ID generation, priority mapping, backoff
tests/
  integration/   Tests that need Postgres and Redis
```

---


## Roadmap

- Kafka consumer that builds a read model for analytics
- Real email provider behind the `Mailer` interface
- Index on `(status, updatedAt)` for the reaper sweep
- Partitioned job history table
- Per-job-type concurrency limits

---

## License

MIT
