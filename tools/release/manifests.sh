#!/usr/bin/env bash
# Joins the per-architecture images that push-candidate.sh recorded into one multi-arch
# manifest list per image, tagged <version>, checks each list names exactly the expected
# platforms, and writes the release .env that pins all images by digest.
#
# Usage: tools/release/manifests.sh <version> <digests file> <release .env out>
# RELEASE_REGISTRY defaults to ghcr.io/beetlestance; RELEASE_ARCHES to "amd64 arm64".
set -euo pipefail

version=${1:?} digests=${2:?} env_out=${3:?}
registry=${RELEASE_REGISTRY:-ghcr.io/beetlestance}
arches=${RELEASE_ARCHES:-amd64 arm64}
printf '%s' "$version" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+' || { echo "Bad version" >&2; exit 2; }
expected=$(for arch in $arches; do echo "linux/$arch"; done | sort | jq -Rsc 'split("\n") | map(select(length > 0))')

: > "$env_out"
for role in backend web worker; do
  repo="$registry/beetle-design-$role"
  sources=()
  for arch in $arches; do
    digest=$(awk -v r="$role" -v a="$arch" '$1 == r && $2 == a { print $3 }' "$digests")
    [ "$(printf '%s\n' "$digest" | grep -cEx 'sha256:[0-9a-f]{64}')" = 1 ] || {
      echo "::error::no single $role $arch digest in $digests" >&2
      exit 1
    }
    sources+=("$repo@$digest")
  done
  docker buildx imagetools create --tag "$repo:$version" "${sources[@]}"
  manifest=$(docker buildx imagetools inspect "$repo:$version" --format '{{json .Manifest}}')
  index=$(jq -r .digest <<< "$manifest")
  printf '%s' "$index" | grep -Eqx 'sha256:[0-9a-f]{64}'
  platforms=$(jq -c '[.manifests[].platform | select(.os != "unknown") | "\(.os)/\(.architecture)"] | sort' <<< "$manifest")
  if [ "$platforms" != "$expected" ]; then
    echo "::error::$repo:$version lists $platforms; expected $expected" >&2
    exit 1
  fi
  name=$(tr '[:lower:]' '[:upper:]' <<< "BEETLE_DESIGN_${role}_IMAGE")
  echo "$name=$repo:$version@$index" >> "$env_out"
  echo "$repo:$version is $index ($platforms)."
done
