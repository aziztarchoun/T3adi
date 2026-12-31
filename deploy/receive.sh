#!/usr/bin/env bash
# The only thing GitHub's SSH key may run on the server (see README.md).
# Expects "release <commit>", and a short-lived registry token on stdin.
set -euo pipefail

read -r action commit extra <<<"${SSH_ORIGINAL_COMMAND:-$*}"
if [[ $action != release || ! $commit =~ ^[0-9a-f]{40}$ || -n $extra ]]; then
  echo "Usage: release <full commit id>" >&2
  exit 2
fi

cd "$(dirname "$(readlink -f "$0")")/.."
exec 9>deploy/.release.lock
flock --nonblock 9 || { echo "Another release is running" >&2; exit 1; }

docker login ghcr.io --username github --password-stdin
trap 'docker logout ghcr.io >/dev/null' EXIT

git fetch --quiet origin "$commit"
git checkout --quiet --detach "$commit"
bash deploy/release.sh "$commit"
