# CampaignProof

CampaignProof is a multi-tenant creator campaign operations platform covering the workflow from structured brief through content approval, publication evidence, and payment readiness.

The repository currently contains the engineering foundation and the first secure product slice: a Next.js web application, NestJS API, NestJS worker, PostgreSQL schema, Redis-backed job infrastructure, local S3-compatible object storage, authentication, and tenant-aware organisation onboarding.

## Requirements

- Node.js 22 or newer
- pnpm 10.33 or newer
- Docker with Docker Compose

## Local setup

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Local endpoints:

- Web: <http://localhost:3000>
- API liveness: <http://localhost:3001/api/health/live>
- API readiness: <http://localhost:3001/api/health/ready>
- Swagger: <http://localhost:3001/docs>
- MinIO console: <http://localhost:9001>
- Mailpit: <http://localhost:8025>

## Validation

```bash
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

## Workspace

```text
apps/web          Next.js product interface
apps/api          NestJS REST API
apps/worker       NestJS background worker
packages/database Prisma schema and database client
```

## Current scope

Implemented:

- Account registration and login with Argon2 password hashing
- Opaque, hashed, revocable server-side sessions
- Secure HTTP-only session cookies
- Organisation creation with owner membership
- Tenant-aware organisation access checks
- Append-only audit and transactional outbox records
- Cross-tenant integration test coverage
- Registration, sign-in, and workspace onboarding screens
- Creator and social-account CRM records
- Brand records and contacts
- Structured campaigns and brief requirements
- Creator assignments with fees and deliverables
- Revocable, expiring creator invitation links
- Creator invitation redemption with email matching
- Mobile creator assignment portal and accept/decline transitions
- Manager campaign setup workspace
- Direct browser-to-object-storage uploads with progress
- Immutable deliverable versions and retry-safe BullMQ processing
- General and time-coded review comments
- Ordered agency and brand approvals with secure review links
- Publication evidence tied to the approved version
- Historical metric checkpoints and engagement calculations
- Append-only finance ledger, payment readiness, and idempotent payment records

In progress next:

The first product milestone is a secure vertical slice:

1. Deterministic automated brief checks inspect submitted versions.
2. Notifications and reminders are delivered through the outbox.
3. Production hardening adds rate limits, monitoring, and browser E2E coverage.

See `CampaignProof_PLAN.md` once it is added to the repository for the complete product roadmap.
