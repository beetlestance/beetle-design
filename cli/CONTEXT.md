# cli

`beetle-design`, the client: builds or reads a bundle and pushes it to an installation, and
exchanges a project's `review.json` with it.
Built by `tools/build-cli.ts` into one file, `dist/cli/beetle-design.js`.

- Adapters (`src/adapters/`) return a `LocalBundle` (`src/local-bundle.ts`): `bundle` reads
  a folder with `manifest.json`; `beetle-lab/` builds one from Beetle Lab's `web/visual`
  (case lists, baselines, accessibility results, board exports); `playwright/` from a JSON
  report's PNG attachments or `*-snapshots/` folders, projects mapped by
  `beetle-design.playwright.json`. Every file it reads must resolve inside the folder.
- Tests use a synthetic Beetle Lab suite in `test/fixtures/beetle-lab/`, never the real one;
  Playwright inputs are written by the test itself.
- `push`: hashes every file, `POST /uploads`, sends only the blobs the installation lacks
  (`src/send.ts`: files up to 1 MiB in batches, larger ones in chunks of its `chunkSize`,
  four requests in flight), then seals and polls `GET /uploads/{id}` once a second
  while images are decoded. Prints counts as it goes and the revision's summary at the end.
- `review pull` writes `review.json` (`--file`, default `./review.json`) and its ETag to
  `<file>.etag`; `review push` checks the file, sends it with `If-Match`, and writes back what
  was stored. A conflict (409) or refusal (422) prints what to do and exits 1.
- Inputs: `--to <url>`, push token from `BEETLE_DESIGN_TOKEN` or `--token-file`.
- Failure: no answer or a server error is retried three times; a refusal prints its code
  and reason and exits 1; usage errors exit 2. Every answer is checked against contracts.
- Test: `npx vitest run cli`.
