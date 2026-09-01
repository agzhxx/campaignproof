#!/usr/bin/env bash
set -euo pipefail

backup_directory="${BACKUP_DIRECTORY:-./backups}"
database_url="${DATABASE_URL:?DATABASE_URL is required}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_directory"

pg_dump --format=custom --no-owner --no-privileges "$database_url" \
  > "$backup_directory/campaignproof-$timestamp.dump"

if command -v mc >/dev/null 2>&1 && [[ -n "${S3_BACKUP_ALIAS:-}" ]]; then
  mc mirror --overwrite "${S3_BACKUP_ALIAS}/campaignproof" \
    "$backup_directory/objects-$timestamp"
fi

find "$backup_directory" -type f -name 'campaignproof-*.dump' -mtime "+${BACKUP_RETENTION_DAYS:-30}" -delete
echo "Backup complete: $backup_directory/campaignproof-$timestamp.dump"
