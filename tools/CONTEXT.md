# tools

Repository checks and builds, run with `node --import tsx`. Never shipped in an image.

- `check-architecture.ts`: import boundaries (`architecture.ts`, ported from Beetle Lab), no
  cycles, 400 lines per module (500 for tests; generated files exempt).
- `check-docs.ts`: 180 lines per doc, 80 per decision, 40 per CONTEXT.md; every relative
  link resolves.
- `build-backend.ts`: bundles `main` and `setup` into `dist/backend` with every dependency
  inlined, so the backend image needs no `node_modules`.
- Test: `npx vitest run tools`.
