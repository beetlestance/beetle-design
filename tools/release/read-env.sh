#!/usr/bin/env bash
# Checks a release .env holds exactly the three digest-pinned image lines for <version> and
# prints them, for `>> "$GITHUB_ENV"` or `export`. Anything else in the file is refused.
#
# Usage: tools/release/read-env.sh <release .env> <version>
set -euo pipefail

file=${1:?} version=${2:?}
registry=${RELEASE_REGISTRY:-ghcr.io/beetlestance}
printf '%s' "$version" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+' || { echo "Bad version" >&2; exit 2; }
pattern() { printf 'BEETLE_DESIGN_%s_IMAGE=%s/beetle-design-%s:%s@sha256:[0-9a-f]{64}' "$1" "${registry//./\\.}" "$2" "${version//./\\.}"; }

if [ "$(wc -l < "$file" | tr -d ' ')" != 3 ] ||
  [ "$(grep -cEx "$(pattern BACKEND backend)" "$file")" != 1 ] ||
  [ "$(grep -cEx "$(pattern WORKER worker)" "$file")" != 1 ] ||
  [ "$(grep -cEx "$(pattern WEB web)" "$file")" != 1 ]; then
  echo "::error::$file is not a release .env for $version" >&2
  exit 1
fi
cat "$file"
