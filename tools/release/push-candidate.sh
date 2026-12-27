#!/usr/bin/env bash
# Pushes one architecture's preserved candidate images (a `docker save` archive holding
# beetle-design-backend:candidate and beetle-design-web:candidate) as <version>-<arch> tags,
# after checking each image's revision label and architecture. Then checks that the pushed
# image has exactly the local image's layers and appends "<role> <arch> <digest>" to <out>.
#
# Usage: tools/release/push-candidate.sh <archive> <amd64|arm64> <version> <revision> <out>
# RELEASE_REGISTRY defaults to ghcr.io/beetlestance (a local registry is used for testing).
set -euo pipefail

archive=${1:?} arch=${2:?} version=${3:?} revision=${4:?} out=${5:?}
registry=${RELEASE_REGISTRY:-ghcr.io/beetlestance}
case "$arch" in amd64 | arm64) ;; *) echo "Bad architecture $arch" >&2 && exit 2 ;; esac
printf '%s' "$version" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+' || { echo "Bad version" >&2; exit 2; }
printf '%s' "$revision" | grep -Eqx '[0-9a-f]{40}' || { echo "Bad revision" >&2; exit 2; }

docker image rm --force beetle-design-backend:candidate beetle-design-web:candidate beetle-design-worker:candidate >/dev/null 2>&1 || true
docker load --input "$archive"

for role in backend web worker; do
  local_ref="beetle-design-$role:candidate"
  label=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$local_ref")
  found=$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$local_ref")
  if [ "$label" != "$revision" ] || [ "$found" != "linux/$arch" ]; then
    echo "::error::$local_ref is $found at revision $label; expected linux/$arch at $revision" >&2
    exit 1
  fi
  remote="$registry/beetle-design-$role:$version-$arch"
  docker tag "$local_ref" "$remote"
  docker push --quiet "$remote"
  digest=$(docker buildx imagetools inspect "$remote" --format '{{json .Manifest}}' | jq -r .digest)
  printf '%s' "$digest" | grep -Eqx 'sha256:[0-9a-f]{64}'
  # The registry may hold a manifest or an index (containerd image store); compare the layers
  # of the linux/<arch> image either way.
  pushed=$(docker buildx imagetools inspect "$registry/beetle-design-$role@$digest" --format '{{json .Image}}' |
    jq -c --arg p "linux/$arch" 'if has("rootfs") then .rootfs.diff_ids else .[$p].rootfs.diff_ids end')
  tested=$(docker image inspect --format '{{json .RootFS.Layers}}' "$local_ref" | jq -c .)
  if [ "$pushed" != "$tested" ] || [ "$pushed" = null ]; then
    echo "::error::$remote does not hold the tested layers" >&2
    exit 1
  fi
  echo "$role $arch $digest" >> "$out"
  echo "Pushed $remote as $digest."
done
