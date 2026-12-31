#!/usr/bin/env bash
# Switches this server to a release whose files are already checked out.
# If anything fails, the previous release keeps running or comes back.
# Usage: deploy/release.sh <commit>
set -euo pipefail

release=${1:?Give the commit to release}
cd "$(dirname "$0")/.."

export COMPOSE_FILE=${COMPOSE_FILE:-deploy/compose.yml}
export COMPOSE_ENV_FILES=${COMPOSE_ENV_FILES:-deploy/.env}
state=deploy/.current-release
previous=$(cat "$state" 2>/dev/null || true)
candidate=t3adi-candidate
switched=no

if [[ -z ${SITE_URL:-} ]]; then
  SITE_URL=$(sed -n 's/^SITE_ADDRESS=//p' "$COMPOSE_ENV_FILES" | tr -d '\r')
  [[ $SITE_URL == http* ]] || SITE_URL=https://$SITE_URL
fi

recover() {
  local status=$?
  docker rm --force "$candidate" >/dev/null 2>&1 || true
  [[ $status -eq 0 ]] && return
  echo "Release $release failed" >&2
  if [[ -z $previous ]]; then
    echo "There is no previous release to go back to" >&2
  else
    git checkout --quiet --detach "$previous"
    if [[ $switched == yes ]]; then
      echo "Going back to $previous" >&2
      RELEASE=$previous docker compose up --detach --wait
    else
      echo "$previous is still running" >&2
    fi
  fi
  exit "$status"
}
trap recover EXIT

export RELEASE=$release
echo "Getting $release"
docker compose pull --quiet --policy missing
docker compose up --detach --wait db
echo "Applying migrations"
docker compose run --rm --no-deps migrate

# Try the new API next to the running one before switching to it.
echo "Checking the new API"
docker rm --force "$candidate" >/dev/null 2>&1 || true
docker compose run --detach --no-deps --name "$candidate" api >/dev/null
for _ in {1..60}; do
  health=$(docker inspect --format '{{.State.Health.Status}}' "$candidate")
  [[ $health == healthy ]] && break
  sleep 1
done
if [[ $health != healthy ]]; then
  docker logs --tail 50 "$candidate" >&2
  exit 1
fi
docker rm --force "$candidate" >/dev/null

echo "Switching"
switched=yes
docker compose up --detach --wait --remove-orphans
bash deploy/smoke.sh "$SITE_URL"
echo "$release" >"$state"
echo "Released $release"

# Keep this release and the previous one, so going back stays possible.
docker image ls --format '{{.Repository}}:{{.Tag}}' 'ghcr.io/aziztarchoun/t3adi-*' |
  grep -v -e ":$release\$" -e ":${previous:-none}\$" |
  xargs --no-run-if-empty docker image rm >/dev/null || true
