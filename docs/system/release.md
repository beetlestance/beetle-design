# Release

`.github/workflows/release.yml` and `tools/release/`. No smoke test or vulnerability scan.

## Trigger

After every CI run on `main` that succeeded on its first attempt for a push, the workflow
checks out that commit and continues only if root `package.json` `version` is plain `X.Y.Z`,
no release `vX.Y.Z` exists, and `CHANGELOG.md` has a `## X.Y.Z` section (a new version without
one fails). So a release is a pull request that sets the version and adds its section.

## Jobs

| Job | Does |
| --- | --- |
| `release/plan` | The checks above |
| `release/candidate` (amd64, arm64) | Builds all three images on native runners, writes CycloneDX SBOMs (Trivy as generator), keeps the images with `docker save` |
| `release/approval-policy` | Fails unless environment `beetle-design-release` requires a reviewer and admits only `main` |
| `release/publish` | After approval: pushes the kept images as `X.Y.Z-amd64`/`-arm64`, joins `X.Y.Z` manifest lists, attests provenance, opens a draft `vX.Y.Z`. Refuses if the release, draft or tag exists |
| `release/promote` | Checks the draft has the `.env`, publishes it, tags all three images `latest` |

Publish never rebuilds; it pushes the exact candidate images.

## What a release holds

Images `ghcr.io/beetlestance/beetle-design-backend`, `-web` and `-worker` (multi-arch, `X.Y.Z`, `latest`),
and release `vX.Y.Z` with the changelog section as notes, `beetle-design.env` (all three images by
digest as `BEETLE_DESIGN_BACKEND_IMAGE`, `BEETLE_DESIGN_WEB_IMAGE` and `BEETLE_DESIGN_WORKER_IMAGE`), `docker-compose.yml`, `renderer-seccomp.json`,
the command as `beetle-design.mjs` ([cli](cli.md)) and six SBOMs. Install: save `beetle-design.env` as `.env` and run `docker compose up -d`.

## Homebrew

`Formula/beetle-design.rb` in the public `beetlestance/homebrew-tap` names the release's
`beetle-design.mjs` and its SHA-256. A workflow there looks for a new release every few hours, or when
started by hand, and opens a pull request that updates both. No secret is shared between the two
repositories.

Maintainer setup: the `beetle-design-release` environment with required reviewers and a
single `main` branch rule; both GHCR packages made public after the first publish.
