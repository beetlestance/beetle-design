Beetle Design follows [semantic versioning](https://semver.org/). Each release on GitHub
carries its section of this file. A release starts when `package.json` on `main` names a
plain `X.Y.Z` version that has no `vX.Y.Z` release and this file has a `## X.Y.Z` section
([release pipeline](docs/system/release.md)).

## Unreleased

The D0 walking skeleton: install with Docker Compose, push bundles from the command line,
see projects on Home.

- **Installation.** `docker compose up -d` starts a one-shot `setup`, the backend and the
  web server on `127.0.0.1:4570`. Every service is read-only, drops all capabilities and
  has CPU, memory and process limits; data lives in one named volume.
- **Push.** `beetle-design push bundle <folder>` and `push beetle-lab <web/visual folder>`
  send a review bundle with a push token from `docker compose run --rm setup token`. Only
  blobs the installation lacks are sent, in chunks. `--dry-run` checks a bundle and sends
  nothing.
- **Upload a bundle.** Pick or drop a bundle .zip on Home. The page reads and checks it,
  refusing hostile archives, then sends it through the same steps and checks as a push.
- **Checks at seal.** The whole bundle is refused, with a sentence naming the file, if its
  manifest, hashes, sizes or any image fail. Every image is decoded once with `sharp` and
  gets one thumbnail.
- **Home.** Each project's latest revision with its counts: cases, shots, expected shots
  missing, scanned and not scanned shots, findings. First-run, loading and not-answering
  states.
- **Browser sessions.** One session per browser from a same-origin exchange, CSRF on
  writes, and one-time pairing codes when network access is on.
- **Hardening.** Socket timeouts and a connection cap, fixed error sentences, a strict CSP,
  actions pinned by SHA, base images by digest, image scans and SBOMs in CI.
- **Docs.** User documentation at `/docs/` in every installation.
- **Release pipeline.** Multi-arch images on GHCR, built and checked from the release
  commit, published after one approval.
