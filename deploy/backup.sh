#!/usr/bin/env bash
# Saves the database, encrypted, to storage outside the server, and deletes
# old copies. Reports success or failure to the address in BACKUP_PING_URL,
# which raises an alert when nothing arrives.
# Usage: deploy/backup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/backup-common.sh

ping_url=$(sed -n 's/^BACKUP_PING_URL=//p' "$backup_env" | tr -d '\r')
[[ -n $ping_url ]] || { echo "BACKUP_PING_URL is not set in $backup_env" >&2; exit 1; }

report() {
  curl --fail --silent --show-error --max-time 10 --retry 5 --output /dev/null \
    "$ping_url$1"
}

dump=$(mktemp)
finish() {
  local status=$?
  rm -f "$dump"
  if [[ $status -ne 0 ]]; then
    echo "Backup failed" >&2
    report /fail || true
  fi
}
trap finish EXIT

# Save to a file first: a dump that stops halfway must never be stored.
in_db pg_dump --username t3adi --format custom t3adi >"$dump"
in_db pg_restore --list <"$dump" >/dev/null

# The first backup creates the storage. If it exists but can't be opened, for
# example with a wrong password, this fails and changes nothing.
restic cat config >/dev/null 2>&1 || restic init

restic backup --stdin --stdin-filename t3adi.dump <"$dump"
restic forget --keep-daily 14 --keep-weekly 8 --prune
restic check
report ""
echo "Backup saved"
