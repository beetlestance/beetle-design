#!/usr/bin/env bash
# Pushes the sample's second revision (build.ts --next) to project `sample` of a running local
# installation, so the browser checks can compare two revisions. Run after smoke.sh.
#
# Usage: tools/sample/push-next.sh        BEETLE_DESIGN_PORT defaults to 4570
set -euo pipefail

port=${BEETLE_DESIGN_PORT:-4570}
base="http://127.0.0.1:$port"
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cd "$root"
node --import tsx tools/release/push-token.ts "$base" "$work/token"
if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$(cat "$work/token")"; fi
node --import tsx tools/sample/build.ts "$work/bundle" --next
tools/release/import.sh "$base" "$work/token" bundle "$work/bundle" project=sample | tee "$work/import.log"
grep -q '"label":"sample-2"' "$work/import.log"
echo "Pushed the sample's second revision."
