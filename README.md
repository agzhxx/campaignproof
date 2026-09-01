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
packages/rules    Deterministic brief evaluation engine and dataset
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
- Deterministic, zero-cost automated brief checks with human finding review
- Optional transcription and semantic-provider boundaries with disabled-by-default cost controls
- Redis-backed rate limits, structured request metrics, security headers, and dependency readiness
- Playwright critical workflow and automated accessibility checks
- Production container topology with smoke, backup, and guarded restore tooling

In progress next:

The first product milestone is a secure vertical slice:

1. Notifications and reminders are delivered through the outbox.
2. Production hardening adds rate limits, monitoring, and browser E2E coverage.

Phase 7 behavior, evaluation results, and provider controls are documented in [Automated brief review](docs/automated-review.md).

Production operations are documented in [Deployment and backups](docs/deployment-and-backups.md). Security assumptions and residual risks are explicit in the [threat model](docs/threat-model.md) and [known limitations](docs/known-limitations.md).

The local seed includes working manager and creator credentials documented in [Demo accounts](docs/demo-accounts.md).

See `CampaignProof_PLAN.md` once it is added to the repository for the complete product roadmap.
