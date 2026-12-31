#!/usr/bin/env bash
# Restores a backup into a separate database, t3adi_restored, and leaves the
# live one alone. With --replace, the restored database then becomes the live
# one, and the old one is kept as t3adi_before_restore.
# Usage: deploy/restore.sh [--replace] [backup id, default: latest]
set -euo pipefail
cd "$(dirname "$0")/.."
source deploy/backup-common.sh

replace=no
if [[ ${1:-} == --replace ]]; then
  replace=yes
  shift
fi
backup=${1:-latest}

# Never switch databases in the middle of a release.
exec 9>deploy/.release.lock
flock --nonblock 9 || { echo "A release is running" >&2; exit 1; }

sql() {
  in_db psql --username t3adi --dbname postgres --set ON_ERROR_STOP=1 \
    --quiet --tuples-only --no-align "$@"
}

if [[ $replace == yes ]] &&
  [[ -n $(sql -c "SELECT 1 FROM pg_database WHERE datname = 't3adi_before_restore'") ]]; then
  echo "t3adi_before_restore still exists from an earlier restore. Delete it first." >&2
  exit 1
fi

dump=$(mktemp)
trap 'rm -f "$dump"' EXIT
restic dump "$backup" /t3adi.dump >"$dump"

sql -c "DROP DATABASE IF EXISTS t3adi_restored WITH (FORCE)" \
  -c "CREATE DATABASE t3adi_restored TEMPLATE template0"
in_db pg_restore --username t3adi --dbname t3adi_restored --exit-on-error <"$dump"

echo "Restored into t3adi_restored:"
sql --dbname t3adi_restored -c "
  SELECT count(*) || ' reports, the latest from ' ||
    coalesce(max(created_at)::text, 'never') FROM reports"
[[ $replace == yes ]] || exit 0

echo "Making it the live database"
docker compose stop api
# If the switch fails, the API must come back with whichever database is live.
trap 'rm -f "$dump"; docker compose start api' EXIT
sql <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
WHERE datname IN ('t3adi', 't3adi_restored') \g /dev/null
BEGIN;
ALTER DATABASE t3adi RENAME TO t3adi_before_restore;
ALTER DATABASE t3adi_restored RENAME TO t3adi;
COMMIT;
SQL
echo "Done. The old database is kept as t3adi_before_restore."
