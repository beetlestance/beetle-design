# tools

Builds and release scripts, run with `node --import tsx`. Never shipped in an image.

- `dev.ts` starts the [local worktree](../CONTRIBUTING.md#local-launch) and reports its addresses.
- `build-backend.ts`: bundles `main` into `dist/backend` with every dependency
  inlined, so the backend image needs no `node_modules`.
- `build-cli.ts`: bundles the `beetle-design` command into `dist/cli.mjs`, one file for Node, and
  stops when an API operation has no command.
- `sample/build.ts`: draws the sample project's screens (a made-up task app, pixel font, no
  copied art) and writes them with the manifest to `backend/sample`. Deterministic; run it
  again after changing a screen and commit the output. `--next <folder>` writes the second
  revision instead; an installation reads it with `BEETLE_DESIGN_SAMPLE_DIR`.
- `release/`: scripts the release workflow runs ([release](../docs/system/release.md)):
  `push-candidate.sh`, `manifests.sh`, `read-env.sh`, `notes.sh`.
