# Image checks at seal, 2026-12-13

Beetle Design commit `8800c28` from [PR #3](https://github.com/beetlestance/beetle-design/pull/3), before the squash merge. Backend and web images
built from that commit and run with the repository's `docker-compose.yml` on an arm64
laptop: the backend container has one CPU and 512 MB. Input: Beetle Lab's visual suite
at commit `87c6046c` with boards from its gallery export, pushed by the same commit's CLI.

## Result

| Measure | Value |
| --- | --- |
| Images decoded | 613 distinct images (490 shots and the distinct board files) |
| Push, first | 22 s in all, about 4 s of it sending 614 files (90.0 MB) |
| Backend memory | peak 186 MiB (`memory.peak` of the container's cgroup) |
| Thumbnails | 613 WebP files, 10.8 MB; largest 480 × 4,096 px |
| Push, again | 0 files sent, 0 images decoded, same revision, 2 s |

`push` printed decoding progress about every tenth of the way ("Decoded 83 of 613
images and made thumbnails.") and then the same counts as the adapter's own record:
205 cases, 490 shots, 6 expected shots missing. The backend logged no errors. The
installation was removed afterwards (`docker compose down -v`).

## Not measured

The viewer limit of 20,000 shots. At this rate (about 30 ms an image on one CPU), the
background decoding of such a bundle would take roughly ten minutes. That is why the
seal answers at once and clients poll instead of waiting on one request.
