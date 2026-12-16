#!/usr/bin/env bash
# Acceptance measurement (docs/system/browser-checks.md): writes the 20,000-shot bundle, pushes
# it over HTTP (tools/release/import.sh) to a running installation, then measures Matrix, Review, Coverage and
# Findings in the pinned Playwright container. Too heavy for CI; run by hand.
#
# Usage: tools/acceptance/measure-matrix.sh
# Needs a disposable loopback installation. Results: dist/browser/measure.json.
set -euo pipefail

port=${BEETLE_DESIGN_PORT:-4570}
base="http://127.0.0.1:$port"
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$root"

curl -fsS --max-time 10 "$base/api/v1/health" >/dev/null
node --import tsx tools/release/push-token.ts "$base" "$work/token"
test -s "$work/token"

node --import tsx tools/acceptance/matrix-bundle.ts "$work/bundle"
start=$(date +%s)
tools/release/import.sh "$base" "$work/token" bundle "$work/bundle" >/dev/null
echo "Import and checks took $(($(date +%s) - start)) s."

mkdir -p dist/browser
# Timings come from the machine's own architecture, never an emulated one.
export BROWSER_PLATFORM="linux/$(docker version --format '{{.Server.Arch}}')"
BEETLE_DESIGN_URL="$base" browser/run.sh npx playwright test --config browser/playwright.config.ts --project measure
cat dist/browser/measure.json
