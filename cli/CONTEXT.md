# cli

`beetle-design`, the client: builds or reads a bundle and pushes it to an installation.
Built by `tools/build-cli.ts` into one file, `dist/cli/beetle-design.js`.

- Adapters (`src/adapters/`) return a `LocalBundle` (`src/local-bundle.ts`): `bundle` reads
  a folder with `manifest.json`; `beetle-lab/` builds one from Beetle Lab's `web/visual`
  (case lists, baselines, accessibility results, board exports). Playwright comes next.
- Tests use a synthetic Beetle Lab suite in `test/fixtures/beetle-lab/`, never the real one.
- `push`: hashes every file, `POST /uploads`, sends only the blobs the installation lacks
  in chunks of its `chunkSize`, then seals and polls `GET /uploads/{id}` once a second
  while images are decoded. Prints counts as it goes and the revision's summary at the end.
- Inputs: `--to <url>`, push token from `BEETLE_DESIGN_TOKEN` or `--token-file`.
- Failure: no answer or a server error is retried three times; a refusal prints its code
  and reason and exits 1; usage errors exit 2. Every answer is checked against contracts.
- Test: `npx vitest run cli`.
