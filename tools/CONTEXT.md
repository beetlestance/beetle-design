# tools

Repository checks and builds, run with `node --import tsx`. Never shipped in an image.

- `check-architecture.ts`: import boundaries (`architecture.ts`, ported from Beetle Lab), no
  cycles, 400 lines per module (500 for tests; generated files exempt).
- `check-docs.ts`: 180 lines per doc, 80 per decision, 40 per CONTEXT.md; every relative
  link resolves.
- `build-backend.ts`: bundles `main` into `dist/backend` with every dependency
  inlined, so the backend image needs no `node_modules`.
- `sample/build.ts`: draws the sample project's screens (a made-up task app, pixel font, no
  copied art) and writes them with the manifest to `backend/sample`. Deterministic; run it
  again after changing a screen and commit the output. `--next <folder>` writes the second
  revision instead, which `sample/install-next.sh` installs for the browser checks by restarting
  the backend with `BEETLE_DESIGN_SAMPLE_DIR` on it (`sample/next.compose.yml`).
- `release/`: scripts the release workflow runs (`docs/system/release.md`): `smoke.sh`
  (Compose smoke with a real push, using `sample-bundle.ts`), `push-candidate.sh`,
  `manifests.sh`, `read-env.sh`, `pull-anonymous.sh`, `notes.sh`.
- `png.ts`: the minimal deterministic PNG writer both synthetic bundles use.
- `acceptance/`: the 20,000-shot bundle (`matrix-bundle.ts`) and `measure-matrix.sh`, which
  pushes it and runs the browser measurement (`npm run measure:matrix`, not in CI).
- Test: `npx vitest run tools`.
