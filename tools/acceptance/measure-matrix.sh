#!/usr/bin/env bash
# Acceptance measurement (docs/system/browser-checks.md): writes the 20,000-shot bundle, pushes
# it with the built CLI to a running installation, then measures Matrix, Review, Coverage and
# Findings in the pinned Playwright container. Too heavy for CI; run by hand.
#
# Usage: tools/acceptance/measure-matrix.sh <path to dist/cli/beetle-design.js>
# Needs the installation's Compose environment (BEETLE_DESIGN_INSTANCE, BEETLE_DESIGN_PORT and
# the image variables) so `setup token` reaches it. Results: dist/browser/measure.json.
set -euo pipefail

cli=${1:?usage: measure-matrix.sh <cli>}
test -f "$cli"
port=${BEETLE_DESIGN_PORT:-4570}
base="http://127.0.0.1:$port"
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$root"

curl -fsS --max-time 10 "$base/api/v1/health" >/dev/null
# The token is the last line `setup token` prints; it never reaches the log or the command line.
docker compose run --rm -T setup token | awk 'NF { line = $0 } END { print line }' > "$work/token"
chmod 600 "$work/token"
test -s "$work/token"

node --import tsx tools/acceptance/matrix-bundle.ts "$work/bundle"
start=$(date +%s)
node "$cli" push bundle "$work/bundle" --to "$base" --token-file "$work/token"
echo "Push and checks took $(($(date +%s) - start)) s."

mkdir -p dist/browser
# Timings come from the machine's own architecture, never an emulated one.
export BROWSER_PLATFORM="linux/$(docker version --format '{{.Server.Arch}}')"
BEETLE_DESIGN_URL="$base" browser/run.sh npx playwright test --config browser/playwright.config.ts --project measure
cat dist/browser/measure.json
