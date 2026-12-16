#!/usr/bin/env bash
# Release smoke: starts the Compose stack from images already present (never builds), checks
# health, the app and the docs, then imports a synthetic bundle over HTTP (tools/release/import.sh) using a push
# token from the browser API. Leaves the stack running; remove it with
#   docker compose down --volumes   (same BEETLE_DESIGN_INSTANCE)
#
# Usage: tools/release/smoke.sh <revision label>
# Needs: BEETLE_DESIGN_BACKEND_IMAGE, BEETLE_DESIGN_WEB_IMAGE, BEETLE_DESIGN_INSTANCE.
set -euo pipefail

revision=${1:?usage: smoke.sh <revision>}
: "${BEETLE_DESIGN_BACKEND_IMAGE:?}" "${BEETLE_DESIGN_WEB_IMAGE:?}" "${BEETLE_DESIGN_INSTANCE:?}"
case "$BEETLE_DESIGN_INSTANCE" in '' | *[!a-z0-9-]*) echo "Bad instance name" >&2 && exit 2 ;; esac
case "$revision" in '' | *[!A-Za-z0-9._-]*) echo "Bad revision label" >&2 && exit 2 ;; esac
port=${BEETLE_DESIGN_PORT:-4570}
base="http://127.0.0.1:$port"
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cd "$root"
docker compose up -d --no-build --pull never --wait --wait-timeout 120

echo "Health:"
curl -fsS --max-time 10 "$base/api/v1/health"
echo
# grep reads to the end: grep -q stops at the first match, and curl then fails writing the rest
# (exit 23) under pipefail.
curl -fsS --max-time 10 "$base/" | grep -F '<div id="root">' >/dev/null
curl -fsS --max-time 10 "$base/docs/" | grep -F 'Beetle Design' >/dev/null
echo "App and docs answer."

# nginx refuses an import over 4 GiB from its Content-Length alone, with the API's JSON error.
refused=$(printf x | curl -sS --max-time 10 -H 'Expect:' -H 'Content-Type: application/zip' \
  -H 'Content-Length: 4294967297' --data-binary @- -w '\n%{http_code}' "$base/api/v1/imports/bundle" || true)
case "$refused" in *'"error":"body_too_large"'*$'\n'413) echo "A 4 GiB + 1 import is refused with JSON." ;;
  *) echo "Oversized import answered: $refused" >&2 && exit 1 ;; esac

node --import tsx tools/release/push-token.ts "$base" "$work/token"
if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$(cat "$work/token")"; fi
test -s "$work/token"

node --import tsx tools/release/sample-bundle.ts "$work/bundle" "$revision"
tools/release/import.sh "$base" "$work/token" bundle "$work/bundle" | tee "$work/import.log"
grep -q "\"name\":\"Release Smoke\"" "$work/import.log"
grep -q "\"label\":\"$revision\"" "$work/import.log"
grep -q '"cases":1,' "$work/import.log"
grep -q '"shots":2,' "$work/import.log"
echo "Smoke passed: the stack answers and published an imported bundle."
