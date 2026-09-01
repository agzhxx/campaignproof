#!/usr/bin/env bash
set -euo pipefail

database_url="${DATABASE_URL:?DATABASE_URL is required}"
backup_file="${1:?usage: scripts/restore.sh /path/to/campaignproof.dump}"

if [[ "${RESTORE_CONFIRM:-}" != "campaignproof" ]]; then
  echo "Restore refused. Set RESTORE_CONFIRM=campaignproof after verifying the target database." >&2
  exit 2
fi
if [[ ! -f "$backup_file" ]]; then
  echo "Backup file not found: $backup_file" >&2
  exit 2
fi

pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname "$database_url" "$backup_file"
echo "Database restore complete from $backup_file"
