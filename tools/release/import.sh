#!/usr/bin/env bash
# Imports a folder over HTTP the way a CI job would (decision 020): zips it, sends it to
# POST /api/v1/imports/<format> with curl, then polls the upload until it is sealed or refused.
# The token stays in a header file, never on the command line or in the log.
#
# Usage: tools/release/import.sh <origin> <token file> <format> <folder> [query, e.g. revision=x]
# Prints the final upload status JSON; exits 1 when the import or its seal is refused.
# With dryRun=true in the query the service answers 200 with its plan; that is printed as is.
# IMPORT_TIMEOUT (seconds, default 1800) bounds the upload, for slow links and large folders.
set -euo pipefail

base=${1:?origin}; token=${2:?token file}; format=${3:?format}; folder=${4:?folder}; query=${5:-}
test -s "$token" && test -d "$folder"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(umask 077 && printf 'Authorization: Bearer %s\n' "$(cat "$token")" > "$work/auth")
(cd "$folder" && zip -qr -X "$work/archive.zip" .)

code=$(curl -sS --max-time "${IMPORT_TIMEOUT:-1800}" -o "$work/import.json" -w '%{http_code}' -H @"$work/auth" \
  -H 'Content-Type: application/zip' --data-binary @"$work/archive.zip" \
  "$base/api/v1/imports/$format${query:+?$query}")
if [ "$code" = 200 ] && case "$query" in *dryRun=true*) true ;; *) false ;; esac; then
  cat "$work/import.json"; echo
  exit 0
fi
if [ "$code" != 202 ]; then
  echo "Import answered $code: $(cat "$work/import.json")" >&2
  exit 1
fi
id=$(sed -n 's/.*"upload":{"id":"\([0-9a-f]\{32\}\)".*/\1/p' "$work/import.json")
test -n "$id"
for _ in $(seq 1 600); do
  curl -fsS --max-time 10 -H @"$work/auth" "$base/api/v1/uploads/$id" > "$work/status.json"
  case "$(cat "$work/status.json")" in
    *'"state":"sealed"'*) cat "$work/status.json"; echo; exit 0 ;;
    *'"state":"refused"'*) echo "Refused: $(cat "$work/status.json")" >&2; exit 1 ;;
  esac
  sleep 1
done
echo "Upload $id did not finish in 10 minutes." >&2
exit 1
