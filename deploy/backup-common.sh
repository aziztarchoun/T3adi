# Shared by backup.sh and restore.sh. Not meant to be run on its own.

export COMPOSE_FILE=${COMPOSE_FILE:-deploy/compose.yml}
export COMPOSE_ENV_FILES=${COMPOSE_ENV_FILES:-deploy/.env}
# Compose wants a release even when only talking to the database.
RELEASE=$(cat deploy/.current-release 2>/dev/null || echo none)
export RELEASE
backup_env=${BACKUP_ENV:-deploy/backup.env}

in_db() {
  docker compose exec -T db "$@"
}

# The host name is fixed, so that a new server continues the same backups.
# When the storage is unreachable, restic retries for a long time: stop it, so
# that the failure is reported.
restic() {
  timeout "${RESTIC_TIME_LIMIT:-10m}" docker run --rm --interactive --hostname t3adi --env-file "$backup_env" \
    restic/restic:0.20.0 --quiet --no-cache "$@"
}
