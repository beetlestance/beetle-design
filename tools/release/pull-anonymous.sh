#!/usr/bin/env bash
# Pulls both images a release .env pins, with no registry credentials at all, for this
# machine's architecture, and checks their revision label. Proves a stranger can install.
#
# Usage: tools/release/pull-anonymous.sh <release .env> <version> <amd64|arm64> <revision>
set -euo pipefail

file=${1:?} version=${2:?} arch=${3:?} revision=${4:?}
case "$arch" in amd64 | arm64) ;; *) echo "Bad architecture $arch" >&2 && exit 2 ;; esac
lines=$("$(dirname "$0")/read-env.sh" "$file" "$version")
DOCKER_CONFIG=$(mktemp -d)
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT

while IFS='=' read -r _ ref; do
  docker image rm --force "$ref" >/dev/null 2>&1 || true
  docker pull --quiet --platform "linux/$arch" "$ref"
  label=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$ref")
  found=$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref")
  if [ "$label" != "$revision" ] || [ "$found" != "linux/$arch" ]; then
    echo "::error::$ref is $found at revision $label; expected linux/$arch at $revision" >&2
    exit 1
  fi
  echo "Pulled $ref anonymously ($found)."
done <<< "$lines"
