#!/usr/bin/env bash
# Release smoke: starts the Compose stack from images already present (never builds), checks
# health, the app and the docs, then pushes a synthetic bundle with the built CLI using a push
# token from `setup token`. Leaves the stack running; remove it with
#   docker compose down --volumes   (same BEETLE_DESIGN_INSTANCE)
#
# Usage: tools/release/smoke.sh <path to dist/cli/beetle-design.js> <revision label>
# Needs: BEETLE_DESIGN_BACKEND_IMAGE, BEETLE_DESIGN_WEB_IMAGE, BEETLE_DESIGN_INSTANCE.
set -euo pipefail

cli=${1:?usage: smoke.sh <cli> <revision>}
revision=${2:?usage: smoke.sh <cli> <revision>}
: "${BEETLE_DESIGN_BACKEND_IMAGE:?}" "${BEETLE_DESIGN_WEB_IMAGE:?}" "${BEETLE_DESIGN_INSTANCE:?}"
case "$BEETLE_DESIGN_INSTANCE" in '' | *[!a-z0-9-]*) echo "Bad instance name" >&2 && exit 2 ;; esac
case "$revision" in '' | *[!A-Za-z0-9._-]*) echo "Bad revision label" >&2 && exit 2 ;; esac
test -f "$cli"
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
curl -fsS --max-time 10 "$base/" | grep -q '<div id="root">'
curl -fsS --max-time 10 "$base/docs/" | grep -q 'Beetle Design'
echo "App and docs answer."

# The token is the last line `setup token` prints; it never reaches the log or the command line.
docker compose run --rm -T setup token | awk 'NF { line = $0 } END { print line }' > "$work/token"
chmod 600 "$work/token"
if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$(cat "$work/token")"; fi
test -s "$work/token"

node --import tsx tools/release/sample-bundle.ts "$work/bundle" "$revision"
node "$cli" push bundle "$work/bundle" --to "$base" --token-file "$work/token" | tee "$work/push.log"
grep -q "^Published Release Smoke $revision as revision " "$work/push.log"
grep -q '^1 case, 2 shots (0 expected shots missing), 0 boards,' "$work/push.log"
echo "Smoke passed: the stack answers and accepted a pushed bundle."
