#!/usr/bin/env bash
# Runs a command in the pinned Playwright container against a running installation, so every
# machine renders as CI does (linux/amd64; emulated on arm64). Host networking reaches the
# installation's published port on 127.0.0.1. BROWSER_PLATFORM overrides the platform, for
# timing runs that must not be emulated.
#
#   browser/run.sh npm run a11y            BEETLE_DESIGN_URL defaults to http://127.0.0.1:4570
#   browser/run.sh npm run visual:update   rewrites browser/baselines/
set -euo pipefail

# The same version as @playwright/test in package.json: update both together, by digest.
image=mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe
root=$(cd "$(dirname "$0")/.." && pwd)
test -d "$root/node_modules/@playwright/test" || { echo "Run npm ci first." >&2 && exit 2; }
installed=$(node -p "require('$root/node_modules/@playwright/test/package.json').version")
case "$image" in *":v$installed-"*) ;; *) echo "@playwright/test $installed does not match $image" >&2 && exit 2 ;; esac

exec docker run --rm --init --ipc=host --network host --platform "${BROWSER_PLATFORM:-linux/amd64}" \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI="${CI:-}" \
  -e BEETLE_DESIGN_URL="${BEETLE_DESIGN_URL:-http://127.0.0.1:4570}" \
  -v "$root:/work" -w /work "$image" "$@"
