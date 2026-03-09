# Multi-Tenant Website Tracking Backend

A multi-tenant event tracking backend built with NestJS, PostgreSQL, and SQS(LocalStack). Tenants send tracking events through a single ingestion endpoint. Events are validated, queued via SQS, persisted by a background worker, and aggregated into daily per campaign.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Multi-Tenant Strategy](#multi-tenant-strategy)
- [Idempotency Strategy](#idempotency-strategy)
- [Aggregation Strategy](#aggregation-strategy)
- [How to Run Locally](#how-to-run-locally)
- [Environment Variables](#environment-variables)
- [Authentication](#authentication)
- [Swagger](#swagger)
- [Example Requests](#example-requests)

---

### Stack

| Layer | Technology |
|-------|-----------|
| Framework | NestJS (TypeScript) |
| Database | PostgreSQL 16 with Row-Level Security |
| Queue | AWS SQS (LocalStack) |
| Auth | JWT access/refresh tokens (HttpOnly cookies) |
| Deployment | Docker Compose (API, worker, migrator, Postgres, LocalStack) |
| Process manager | PM2 (for running multiple worker instances) |

### Components and communication

```
  Client (tracking pixel) ──────────> NestJS API (port 3000)
                                        │
                             ┌──────────┼──────────┐
                             │          │          │
                         validates   enqueues   serves
                         tenant +    events     auth +
                         campaign    to SQS     campaign
                             │          │       CRUD
                             v          v          │
                        PostgreSQL   SQS Queue     │
                        (TCP/5432)   (HTTP/4566)   │
                             ^          │          │
                             │          v          │
                             │     Worker(s)       │
                             │     (separate       │
                             │      process)       │
                             │          │          │
                             └──────────┘          │
                              persists events      │
                              + upserts daily      │
                                aggregates         │
                                                   │
                             HTTP (JSON) <─────────┘
                             responses to clients
```

**Key components:**

- **NestJS API server** -- Handles authentication (JWT), campaign CRUD, and event ingestion. The ingestion endpoint validates the payload, checks that the tenant and campaign exist, enqueues the event to SQS, and returns 202 Accepted. It does not write events to the database directly.
- **SQS queue** -- Decouples ingestion from persistence.
- **Worker** -- A separate NestJS process that long-polls SQS, persists events to the Event table, and atomically increments daily aggregates. I used PM2 to run muliple worker.
- **PostgreSQL** -- Database with Row-Level Security (RLS) for tenant isolation. Two database roles are used: `postgres` (superuser) for migrations and `app_user` (NOBYPASSRLS) for runtime.
- **Migrator** -- A short-lived Docker container that runs Prisma migrations and seeds on startup, then exits. Uses the `postgres` superuser so RLS does not block schema changes.

**Security layers:**

- Helmet for HTTP security headers
- CORS
- Rate limiting via `@nestjs/throttler`
- Global exception filter with a consistent error envelope
- JWT access/refresh token authentication and RBAC
- Row-Level Security at the database level

**Unified response envelope:**

All responses follow the same shape:

```json
// Success
{ "statusCode": 200, "data": { ... }, "error": null }

// Error
{ "statusCode": 400, "data": null, "error": { "message": "..." } }
```

---

## Multi-Tenant Strategy

Tenants are isolated at both the application and database layers.

**Why a TenantUser join table instead of putting tenant_id on User:**

I designed it this way to support users beyond just tenant members (e.g. system administrators). Placing `tenant_id` directly on the User model would force every user to belong to exactly one tenant, which is too restrictive. The `TenantUser` join table solves this:

- A user can exist without belonging to any tenant (system-level users).
- A user can belong to multiple tenants with different roles per tenant.(BUT Currently, a user can belong to only one tenant, but we can easily support it if needed in the future.)
- The role (`tenant-admin` or `tenant-user`) is scoped to the tenant relationship.

**Row-Level Security (RLS):**

Tenant-scoped tables (`campaigns`, `events`, `event_aggregates_daily`) have RLS policies enabled and forced:

Before every query, the application sets a session-local variable:

```sql
SELECT set_config('app.current_tenant_id', '<tenant-uuid>', true);
```

**Two database users:**

| User | Privileges | Purpose |
|------|-----------|---------|
| `postgres` | Superuser (BYPASSRLS) | Migrations and seeding only |
| `app_user` | NOSUPERUSER, NOBYPASSRLS | API and worker runtime -- RLS is enforced |

The `tenant_users` table intentionally does not have RLS. The auth flow must look up `TenantUser` to discover the tenant context before it can set the RLS variable, so it cannot have a tenant context already set.

---

## Idempotency Strategy

The `event_id` field is required on every ingestion request. This was a deliberate design choice after considering alternatives:

**Why not hash the request body for deduplication?** The payload includes a `timestamp` field. If a client retries the same logical event but regenerates the timestamp (e.g. `new Date()` on each attempt), the hash would differ and the duplicate would slip through. This makes hash-based deduplication unreliable for this use case.

**Why require `campaign_id`?** Events are aggregated per campaign per day. Without `campaign_id` at ingestion time, there is no way to attribute the event to a campaign for aggregation. Including it in the required payload ensures every event is correctly attributed from the start.

**How deduplication works at the database level:**

The `events` table has a unique constraint on `(tenantId, eventId)`


When the worker processes a message:

1. It attempts `event.create` inside a transaction.
2. If the event already exists, PostgreSQL raises a unique constraint violation (Prisma error code `P2002`).
3. The worker catches `P2002`, logs the duplicate, and returns without incrementing the aggregate.
4. The SQS message is deleted.

This means:
- **First delivery**: Event inserted, aggregate incremented, message deleted.
- **Duplicate delivery** (SQS at-least-once, worker crash after insert but before delete, etc.): Insert fails with P2002, aggregate is NOT incremented, message deleted. No double-counting.

---

## Aggregation Strategy

Daily event counts are maintained in a separate `event_aggregates_daily` table rather than computed on-the-fly from the `events` table.

**Why a separate table?** The `events` table grows with every ingested event and can become very large. Computing aggregates by queries would become increasingly expensive over time. The `event_aggregates_daily` table is orders of magnitude smaller -- one row per tenant/campaign/day -- so reads are fast regardless of event volume.

**How it works:** The worker atomically upserts the aggregate within the same transaction as the event insert.

This atomic increment is safe under concurrent workers -- PostgreSQL serializes conflicting upserts on the same row.

**Why the events table is append-only:** If events could be updated or deleted after they have been aggregated, the aggregate counts would become incorrect. A database-level trigger prevents this.

Any attempt to UPDATE or DELETE an event row raises an exception. This guarantees that once an event is counted in the aggregate, the underlying data cannot change.

**Assumption on timestamps:** Event timestamps are expected to be valid UTC ISO 8601 strings (e.g. `2026-03-05T12:00:00.000Z`). Aggregates are bucketed by the event's timestamp date (UTC), not the processing time, so daily counts reflect when events occurred. If the worker processes events with a delay (e.g. due to a backlog or downtime), the aggregates still attribute events to their original day. The ingestion DTO enforces strict ISO 8601 validation to ensure timestamps are well-formed.

---

## How to Run Locally

### Prerequisites

- Docker and Docker Compose
- Node.js 22+ and Yarn (for local development without Docker)

**Troubleshooting database roles:** The Docker setup uses an init script (`docker/init-app-user.sql`) mounted into the Postgres container's entrypoint to create a restricted `app_user` role with `NOBYPASSRLS`. This script only runs on first database initialization. If you encounter errors related to database roles (e.g. `role "postgres" does not exist` or permission issues), try removing the volume and rebuilding as shown above. If the issue persists, you can use a separate PostgreSQL instance with a single superuser role and point `DATABASE_URL` to it directly -- this bypasses the two-role setup and RLS will not be enforced, but it will let you run and test the application without role-related errors.

### With Docker (recommended)

```bash
# Start everything: postgres, localstack, migrator, api, worker
docker compose up --build

# The migrator runs automatically:
#   1. prisma migrate deploy (applies migrations)
#   2. prisma db seed (creates demo data)
#   3. grants permissions to app_user
```

The API is available at `http://localhost:3000`.

If you have a stale `pgdata` volume from a previous run, remove it first:

```bash
docker compose down -v
docker compose up --build
```


### Without Docker (local development)

```bash
# Install dependencies
yarn install

# Set up environment
cp .env.docker .env   # then edit DATABASE_URL to point to your local Postgres

# Run migrations and seed
npx prisma migrate deploy
npx prisma db seed

# Start the API (watch mode)
yarn start:dev

# In a separate terminal, start the worker
yarn worker:dev:start
```

You will need a running PostgreSQL instance and LocalStack (or real SQS) for the queue.

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | `production` or `development` | -- |
| `PORT` | API server port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | -- |
| `SQS_QUEUE_URL` | SQS queue URL (LocalStack or AWS) | -- |
| `AWS_REGION` | AWS region | `us-east-1` |
| `AWS_ACCESS_KEY_ID` | AWS access key (use `test` for LocalStack) | -- |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key (use `test` for LocalStack) | -- |
| `AWS_ENDPOINT_URL` | LocalStack endpoint (omit for real AWS) | -- |
| `ACCESS_TOKEN_SECRET` | Secret for signing JWT access tokens | -- |
| `REFRESH_TOKEN_SECRET` | Secret for signing JWT refresh tokens | -- |
| `CORS_ORIGIN` | Allowed CORS origin | `*` |

See `.env.docker` for the Docker Compose defaults.

---

## Authentication

The API uses JWT with access and refresh tokens.

**Login:** `POST /auth/login` with `{ "email": "...", "password": "..." }`. Returns an `accessToken` in the response body and sets a `refresh_token` HttpOnly cookie.

**Access protected routes:** Include the access token as a Bearer token:
```
Authorization: Bearer <accessToken>
```

**Refresh:** `POST /auth/refresh` -- uses the HttpOnly cookie automatically. Returns a new access token and rotates the refresh cookie.

**Logout:** `POST /auth/logout` -- clears the refresh cookie.

**Token lifetimes:**
- Access token: 15 minutes
- Refresh token: 7 days (HttpOnly, Secure, SameSite=Strict cookie)

**Demo users (from seed data):**

| Email | Password | Role | Tenant |
|-------|----------|------|--------|
| admin@example.com | Password123! | tenant-admin | Acme Corp |
| admin@acme.com | Password123! | tenant-admin | Acme Corp |
| user@acme.com | Password123! | tenant-user | Acme Corp |
| admin@beta.com | Password123! | tenant-admin | Beta Inc |
| user@beta.com | Password123! | tenant-user | Beta Inc |

---

## Swagger

Interactive API documentation with request/response examples is available at:

```
http://localhost:3000/api
```

All endpoints include example payloads and response schemas. Use the "Authorize" button to set your Bearer token for protected routes.

---

## Example Requests

Full request/response examples with all fields are available in the Swagger UI at `/api`. Below are minimal curl examples for reference.

### Auth

```bash
# Login
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@acme.com", "password": "Password123!"}'

# Response: { "statusCode": 201, "data": { "accessToken": "eyJ..." }, "error": null }
# A refresh_token cookie is also set automatically.
```

### Campaign endpoints (requires auth)

```bash
# List campaigns (paginated)
curl http://localhost:3000/list-campaign?page=1&limit=10 \
  -H "Authorization: Bearer <accessToken>"

# Create campaign (tenant-admin only)
curl -X POST http://localhost:3000/create-campaign \
  -H "Authorization: Bearer <accessToken>" \
  -H "Content-Type: application/json" \
  -d '{"name": "Summer Sale 2026"}'

# Get campaign by ID
curl http://localhost:3000/get-campaign/<campaign-uuid> \
  -H "Authorization: Bearer <accessToken>"
```

### Ingestion (public, no auth required)

```bash
curl -X POST http://localhost:3000/events/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id": "d290f1ee-6c54-4b01-90e6-d701748f0851",
    "campaign_id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
    "event_id": "evt_unique_123",
    "ip_address": "203.0.113.10",
    "user_agent": "Mozilla/5.0",
    "timestamp": "2026-03-05T12:00:00.000Z"
  }'

# Response: { "statusCode": 202, "data": { "accepted": true, "message": "Event queued" }, "error": null }
```

### Verifying the worker processed events (test-only endpoints)

The following endpoints require no authentication and exist solely to verify that the SQS worker is consuming messages and persisting data correctly. They require a `tenant_id` query parameter (RLS is enforced).

```bash
# List processed events for Acme Corp (optionally filter by event_id)
curl http://localhost:3000/events/list?tenant_id=d290f1ee-6c54-4b01-90e6-d701748f0851
curl http://localhost:3000/events/list?tenant_id=d290f1ee-6c54-4b01-90e6-d701748f0851&event_id=acme-spring-evt-1

# List daily aggregates for Acme Corp (optionally filter by campaign_id)
curl http://localhost:3000/events/aggregates?tenant_id=d290f1ee-6c54-4b01-90e6-d701748f0851
curl http://localhost:3000/events/aggregates?tenant_id=d290f1ee-6c54-4b01-90e6-d701748f0851&campaign_id=a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d

# List processed events for Beta Inc
curl http://localhost:3000/events/list?tenant_id=f47ac10b-58cc-4372-a567-0e02b2c3d479
```

### Verifying the SQS queue

To confirm events are being enqueued before the worker picks them up, you can inspect the LocalStack SQS queue directly.

**Using the AWS CLI (from inside the LocalStack container):**

```bash
# Exec into the LocalStack container
docker compose exec localstack bash

# List queues
aws sqs list-queues --region us-east-1 --endpoint-url http://localstack:4566

# Check message counts
aws sqs get-queue-attributes \
  --queue-url "http://localstack:4566/000000000000/tracking-events" \
  --attribute-names ApproximateNumberOfMessages \
  --region us-east-1 \
  --endpoint-url http://localstack:4566

# Peek at messages without consuming them
aws sqs receive-message \
  --queue-url "http://localstack:4566/000000000000/tracking-events" \
  --max-number-of-messages 5 \
  --visibility-timeout 0 \
  --region us-east-1 \
  --endpoint-url http://localstack:4566
```

**Using LocalStack Desktop:** If you have [LocalStack Desktop](https://docs.localstack.cloud/user-guide/tools/localstack-desktop/) installed, you can connect it to your running instance and browse queues, view message counts, and inspect individual messages through a graphical interface.
