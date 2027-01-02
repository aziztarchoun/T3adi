#!/usr/bin/env bash
# Checks that a running T3adi answers: website, API with database, reports.
# Usage: deploy/smoke.sh https://example.tn [https://api.example.tn]
# The second address is for an API that has its own.
set -euo pipefail

url=${1:?Give the address of the site}
api=${2:-$url}

get() {
  curl --fail --silent --show-error --max-time 10 \
    --retry 10 --retry-delay 3 --retry-all-errors "$1"
}

expect() {
  local body
  body=$(get "$2") || { echo "FAILED: $1" >&2; exit 1; }
  [[ $body == *"$3"* ]] || { echo "FAILED: $1 gave an unexpected answer" >&2; exit 1; }
  echo "ok: $1"
}

expect "website" "$url/" '<div id="root">'
expect "offline support" "$url/sw.js" 'precache'
expect "API and database" "$api/api/health/ready" '"ready"'
expect "report list" "$api/api/reports" '['
