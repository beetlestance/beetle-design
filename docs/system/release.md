# Release

`.github/workflows/release.yml` and the scripts in `tools/release/`. First run: v0.1.0 on
14 December 2026, every job passing on the first attempt. Releases run no smoke test, no
vulnerability scan and no anonymous-pull check.

## What starts a release

The workflow runs after every CI run on `main` that succeeded on its first attempt for a
push. It checks out that exact commit and does nothing unless all of these hold:

- root `package.json` `version` is a plain `X.Y.Z`;
- GitHub has no release `vX.Y.Z`;
- `CHANGELOG.md` has a `## X.Y.Z` section. A new version without one fails the run.

So a release is a pull request that sets the version and adds its changelog section.
Merging anything else is a no-op.

## Jobs

| Job | Does |
| --- | --- |
| `release/plan` | The checks above, on the exact CI commit |
| `release/candidate` (amd64, arm64) | On native runners: builds both images and writes their CycloneDX SBOMs (with Trivy, as a generator only), then keeps the images with `docker save` |
| `release/approval-policy` | Fails unless the `beetle-design-release` environment requires a reviewer and admits only `main` |
| `release/publish` | Waits for that approval. Pushes the kept images as `X.Y.Z-amd64`/`-arm64`, checks the registry holds the kept layers, joins them into `X.Y.Z` manifest lists, attests build provenance, and opens a **draft** release `vX.Y.Z` |
| `release/promote` | Checks the draft carries the published `.env`, publishes the release, then tags both images `latest` |

Publish never rebuilds: it pushes the exact images the candidate job built, as Beetle Lab
does. A rebuild would not be byte-identical (`apk upgrade`, timestamps).

## What a release holds

- Images `ghcr.io/beetlestance/beetle-design-backend` and `-web`, multi-arch, tagged
  `X.Y.Z`, and `latest` once promoted; provenance attestations in the registry.
- Release `vX.Y.Z` with the changelog section as notes and these assets:
  `beetle-design.env` (pins both images by digest as `BEETLE_DESIGN_BACKEND_IMAGE` and
  `BEETLE_DESIGN_WEB_IMAGE`), `docker-compose.yml` from the release commit, and four
  CycloneDX SBOMs (two images, two architectures).

To install a release: download both files, save `beetle-design.env` as `.env`, and run
`docker compose up -d`.

## What the maintainer must configure

1. **Environment.** Create `beetle-design-release` (Settings › Environments) with
   **Required reviewers** (at least one person or team) and **Deployment branches and
   tags** set to selected branches with exactly one rule, `main`. Without this,
   `release/approval-policy` stops the run before anything is published.
2. **Package visibility.** The first publish creates both GHCR packages, possibly private.
   Make both packages public (package settings › Change visibility) so anyone can pull the
   release. Later releases need nothing.

A failed run leaves at most pushed images and a draft. `release/publish` refuses to run
while a `vX.Y.Z` release, draft or tag exists: delete the draft or raise the version.
