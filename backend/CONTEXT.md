# backend

The HTTP API and the installation's state. Hexagonal: `domain` and `application` import
no Node, Fastify or SQLite; `ports` name what the core needs; `adapters` implement them.
Data ports answer promises; a check that guards a write runs inside the store's transaction.

- Inputs: HTTP under `/api/v1`, including .zip imports (`POST /imports/{format}`, the one route that
  unpacks an archive: `adapters/imports/`, the page's zip rules ported, Beetle Lab and Playwright
  adapters in `adapters/imports/`; staged in `staging/import-*`, removed after, swept at start; a `keep=true` dry run stays 15 min for one `POST /imports/staged/{id}`, `application/staged-imports.ts`); environment (`BEETLE_DESIGN_DATA`, `_ORIGIN`, `_LISTEN_HOST`,
  `_LISTEN_PORT`, `_SAMPLE` on/off, `_SAMPLE_DIR`, `_S3_*`, `_REDIS_*`, `_POSTGRES_*`); the sample bundle in `sample/`, written by
  `tools/sample/build.ts` and copied to `/app/sample` in the image.
- Outputs: JSON shaped by `@beetle-design/contracts`; every response `no-store`.
- Effects: startup (`bootstrap/prepare.ts`) creates `data/{backend,blobs,staging}`, migrates `design.sqlite` (or PostgreSQL, `adapters/postgres/`, [database](../docs/system/database.md); `bootstrap/import-sqlite.ts` imports SQLite; all missing steps in one transaction; `bootstrap/backup.ts`/`restore.ts` archive the default volume, `adapters/archive/`) and
  installs the sample as project `_sample` (ids starting with `_` are the installation's; pushes and imports cannot name them)
  through the push use cases (`application/install-sample.ts`), once: an unchanged sample adds nothing, a removed one is not put back
  (`data/backend/sample-installed`); before it, a one-time move of project `sample` (`application/move-sample.ts`, `data/backend/sample-moved`); The browser API manages the push token. Uploads stage in `staging/`, publish to `blobs/` or the
  S3 bucket ([storage](../docs/system/storage.md); `bootstrap/copy-blobs.ts` copies a volume's blobs there).
  The seal decodes images with `sharp` in the background (`application/seal-upload.ts`) and
  stores WebP thumbnails as blobs; `sharp` is the one package the image installs. Removing
  a refused upload or a project (`upload-activity.ts`, `remove-project.ts`) deletes only blobs
  nothing else names (`sqlite/orphans.ts`, under `blobLock`). A refused sample is a setup warning; its upload is removed.
  `review.json` is one row per project in `reviews`; `domain/review-merge.ts` applies the
  lifecycle rules per role, new comments and decisions are checked against the named
  revision's manifest, a resolution's label becomes a revision id, and the `UPDATE` checks the version (`If-Match`).
  Home's list (`application/list-projects.ts`) counts each project's review against its latest
  revision's case ids (manifest JSON, kept by hash); a project with no review reads nothing more.
  Comment export (`application/comment-export.ts`, [comment export](../docs/system/comment-export.md)) reads the review
  and manifests and writes nothing; the report is pure (`domain/comment-export.ts`, `export-text.ts`).
  Comparison (`compare-revisions.ts`, `changed-regions.ts`, [comparison](../docs/system/comparison.md)) reads two
  manifests for the index and decodes two images with `sharp` for regions, one pair at a time; both are cached in memory.
- Limits: 1 MiB JSON bodies (9 MiB to start an upload, 4 GiB per import, one import at a time), 8 MiB chunks and batches (1,000 files), viewer limits at
  seal (`domain/limits.ts`); exact `Host` check, no repeated `Host`/`Origin`, 16 KiB of
  headers; 5 min per request (30 min for imports, `body-deadline.ts`), 64 connections (`serverLimits`); push token on uploads;
  review: 8 MiB, 50,000 comments, push token or session (CSRF on writes) on one URL.
  Identity ([security](../docs/system/security.md)): sessions carry their account and role (`session/accounts.ts`); `domain/people.ts` names actors.
  Viewers: `domain/viewer-entries.ts` (matching), `session/admission.ts` (sign-in), `allow-list-routes.ts`, `sqlite/viewer-store.ts`;
  every route declares its roles in `route-access.ts` (an undeclared one fails at startup).
- Failure: start refuses a database behind or ahead of this release; errors answer
  `{ error, message }` with fixed sentences (`http-errors.ts`) and are logged, never hidden.
