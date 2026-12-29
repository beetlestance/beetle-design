# Uploads, sample and removal

Every client (the page's **Upload a .zip**, imports, the sample, `curl`) publishes a
bundle through the same steps. Code: `backend/src/application/` (`create-upload.ts`,
`receive-chunk.ts`, `receive-batch.ts`, `seal-upload.ts`), `domain/limits.ts`,
`domain/batch.ts`, `adapters/http/upload-routes.ts`; clients share `contracts/src/batch.ts`.

Credentials: a [token](security.md#personal-access-tokens) with **upload** (`Authorization:
Bearer`; a bearer request never falls back to a cookie) or, with a cookie and no bearer token,
a session with CSRF (decision 017). Either way the person must be an Admin of
the project.

## Steps

1. **Start** `POST /api/v1/uploads`: every file's path, size and SHA-256. The list includes
   `manifest.json` (at most 16 MiB), no image over 40 MiB, relative paths inside the bundle.
   `design`, with `project`, names the version of that project's design it was built from (`v3` or an id;
   422 `design_version_unknown`). Answers the upload id, hashes not yet stored, `chunkSize` (8 MiB) and `batch`
   `{ bytes, files }`. Open uploads older than 24 hours are refused and their staging deleted
   when the next upload starts or the
   [unused-files sweep](services.md#blob-storage) runs; it also deletes old staging of uploads
   that are not open.
2. **Chunks** `PUT /uploads/{id}/blobs/{sha256}?offset=n` to `staging/<upload>/<hash>.part`. A
   chunk starts at or before the bytes received; an overlap must match (`chunk_conflict`), a
   gap is `offset_mismatch`. A complete file is hashed (`hash_mismatch` drops it) and stored
   once by hash ([services](services.md#blob-storage)).
3. **Batches** `POST /uploads/{id}/batch` (decision 018): big-endian u32 count, then per file
   a 32-byte SHA-256, u32 length and bytes; 1 to 1,000 non-empty files, at most 8 MiB, lengths
   using exactly every byte. Parsed whole before writing (`invalid_batch`,
   `blob_not_in_upload`); then each file takes the chunk path. A file already stored is
   accepted again, so a retried batch succeeds. Clients batch files up to 1 MiB, four
   requests in flight, three attempts each.
4. **Seal** `POST /uploads/{id}/seal`: `upload_incomplete` until every file arrived. Then the
   manifest's schema, that every shot, board and `evidence` file was sent with matching hashes,
   unique ids, no unnamed file, PNG headers within 16,384 px and shot sizes as declared; any
   problem is 422 `bundle_refused` naming the file and value. Otherwise 202 `checking`.
5. **Decode** in the background with `sharp`, one image at a time, every pixel read; a decoder
   error or more than 16,384² pixels refuses the bundle. Each image gets one WebP thumbnail
   within 480 × 4,096 px, recorded in `images`, so a shared image is never decoded again. A
   restart mid-check leaves the upload `open`; sealing again decodes only the rest.
6. **Publish** in one transaction: the project (id from the product name unless given; a
   [design's project](designs.md#design-and-implementation) gains an implementation) and
   the revision with its counts (cases, shots, skins, viewports, boards, scanned shots,
   findings, expected shots missing). The same manifest again returns the latest
   revision, and a `design` sent with it replaces the one kept.

Clients poll `GET /uploads/{id}`: `open`, `checking` with images checked, `sealed` with the
revision, or `refused` with the reason.

## Sample

At startup the backend installs `/app/sample` (`BEETLE_DESIGN_SAMPLE_DIR`, built by
`tools/sample/build.ts`) as project `_sample` through the same steps
(`application/install-sample.ts`), once: marker `data/backend/sample-installed`, kept when
the project is removed. `BEETLE_DESIGN_SAMPLE=off` disables it. A refusal warns, removes its
upload and the backend starts without it. Before installing, `application/move-sample.ts`
(marker `sample-moved`) renames a project `sample` from earlier releases to `_sample` in one
transaction when every revision's `product.generator` is `beetle-design sample`; a project
with owner pushes stays theirs. A failed move changes nothing and retries at next start.
The sample design is installed next ([designs](designs.md#sample-design)).

## Removal

Old versions can lose their pictures while they stay
([old screenshots](services.md#old-screenshots)). **Remove** deletes a refused upload (`application/upload-activity.ts`; **Cancel** removes an open one the
same way, with `cancel=true`) or a project with its
revisions, review and uploads (`remove-project.ts`), then the blobs and thumbnails nothing
else names (`sqlite/orphans.ts`, under the hash's publish lock).

A project's removal answers once its records are deleted and its refused uploads discarded;
its files, thousands of them in a large project, are deleted afterwards
(`application/removed-files.ts`), a failure logged. A backend that stops starts no further
file and waits for those under way. A file left behind has no record, so the
[unused-files sweep](services.md#blob-storage) takes it once it is older than the retention.
The request may name the project's `createdAt`: a project created at another time under the
same id is then not removed (404 `project_not_found`). The app names it, and where no answer
came reads the list and closes the dialog if that project is gone.
