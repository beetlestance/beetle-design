#!/usr/bin/env bash
# Prints the body of CHANGELOG.md's "## <version>" section (up to the next "## " heading).
# Fails if the section is missing or empty.
#
# Usage: tools/release/notes.sh <version> [CHANGELOG.md]
set -euo pipefail

version=${1:?} changelog=${2:-CHANGELOG.md}
printf '%s' "$version" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+' || { echo "Bad version" >&2; exit 2; }
notes=$(awk -v v="$version" '
  /^## / { if (inside) exit; split($0, w, " "); inside = (w[2] == v); next }
  inside { print }
' "$changelog")
if [ -z "$(tr -d '[:space:]' <<< "$notes")" ]; then
  echo "::error::$changelog has no notes under ## $version" >&2
  exit 1
fi
printf '%s\n' "$notes"
