# Deployment, smoke tests, and backups

## Production topology

`docker-compose.production.yml` runs Caddy with automatic TLS, separate web/API/worker containers, PostgreSQL, password-protected Redis, and private MinIO storage. A one-shot migration service must complete before the API and worker start. The API is considered healthy only when PostgreSQL, Redis, and object storage respond.

Copy the environment names from `.env.example` into a secret manager or an untracked deployment `.env`. At minimum set strong unique values for `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `SESSION_SECRET`, and `METRICS_TOKEN`, plus the three public DNS names. Update `deploy/minio-cors.json` to the real app origin before deployment.

```bash
APP_VERSION="$(git rev-parse --short HEAD)" \
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Run the smoke test after DNS/TLS and containers are ready:

```bash
SMOKE_WEB_URL=https://app.example.com \
SMOKE_API_URL=https://api.example.com \
pnpm smoke
```

The smoke test fails unless the web page, API liveness, and full dependency readiness all succeed. Roll back by deploying the previous immutable Git commit/image. Database migrations are forward-only; review migrations for backward compatibility before deployment.

## Monitoring

Scrape `/api/metrics` with `Authorization: Bearer <METRICS_TOKEN>`. Alert on readiness failure, sustained 5xx responses, rising p95 latency, queue failures, disk usage, backup age, and certificate expiry. Request and error events are JSON lines carrying the request ID; ship stdout/stderr to the operator's log platform.

## Backup and restore

Run `scripts/backup.sh` from a locked-down scheduled host with `pg_dump` installed. `BACKUP_DIRECTORY` must be on encrypted durable storage. If MinIO Client is configured, set `S3_BACKUP_ALIAS` to mirror the private bucket too.

Recommended minimum policy: daily database and object backups, 30-day retention, a second encrypted off-site copy, and a quarterly restore drill. Database and object backups should be captured in the same maintenance window.

```bash
DATABASE_URL="$DATABASE_URL" BACKUP_DIRECTORY=/secure/backups scripts/backup.sh
```

Restore into a new database first and validate it before redirecting traffic. The confirmation value prevents accidental execution:

```bash
RESTORE_CONFIRM=campaignproof DATABASE_URL="$RESTORE_DATABASE_URL" \
scripts/restore.sh /secure/backups/campaignproof-YYYYMMDDTHHMMSSZ.dump
```

Record the backup timestamp, restore duration, migration status, row-count checks, object sample checks, and smoke-test output for every drill.
