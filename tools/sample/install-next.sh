#!/usr/bin/env bash
# Installs the sample's second revision (build.ts --next) in a running local installation, so the
# browser checks can compare two revisions. No push can name the sample's project (`_sample`), so
# this restarts the backend with BEETLE_DESIGN_SAMPLE_DIR on the --next build (next.compose.yml):
# the startup sample step installs it as the latest revision, since it is not the current one.
# Run after smoke.sh, with the same BEETLE_DESIGN_* variables.
#
# Usage: tools/sample/install-next.sh
set -euo pipefail

: "${BEETLE_DESIGN_BACKEND_IMAGE:?}" "${BEETLE_DESIGN_WEB_IMAGE:?}" "${BEETLE_DESIGN_INSTANCE:?}"
case "$BEETLE_DESIGN_INSTANCE" in '' | *[!a-z0-9-]*) echo "Bad instance name" >&2 && exit 2 ;; esac
root=$(cd "$(dirname "$0")/../.." && pwd)
# Inside the repository (git-ignored), readable by the backend's own user through the bind mount.
next="$root/dist/sample-next/$BEETLE_DESIGN_INSTANCE"

cd "$root"
rm -rf "$next"
node --import tsx tools/sample/build.ts "$next" --next
chmod -R a+rX "$next"
# Web is recreated with the backend: Nginx resolves the backend's address when it starts.
BEETLE_DESIGN_SAMPLE_NEXT="$next" docker compose -f docker-compose.yml -f tools/sample/next.compose.yml \
  up -d --no-build --pull never --force-recreate --wait --wait-timeout 120
docker compose logs --no-color backend | tee "$next.log" | grep -F 'Sample project installed (revision sample-2).' >/dev/null ||
  { echo "The backend did not install sample-2:" >&2; cat "$next.log" >&2; exit 1; }
echo "Installed the sample's second revision."
