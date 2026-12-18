# Imports as built

Status: current. Part of [what is built](README.md). Decision
[020](../decisions/020-http-only-operation.md) and the
[HTTP-only plan](https://github.com/beetlestance/beetle-design/blob/3b3802f67974a19bc21530762b33b2155290f9a9/docs/plans/active/http-only.md); decision [025](../decisions/025-imports-from-standard-output.md) for the Playwright format.

`POST /api/v1/imports/{format}` takes a .zip and publishes it through the upload steps.
It is the one place the server unpacks an archive; the page's **Upload screenshots** still
unpacks a bundle in the browser ([decision 017](../decisions/017-browser-zip-upload.md)) and sends
Playwright output here, checked once and then published from staging (below).

## Request

| Part | Rule |
| --- | --- |
| `format` | `bundle` or `playwright`; anything else 400 `invalid_request` |
| Credentials | The upload routes' rule: push token, or a session with CSRF and the exact `Origin` |
| Body | `Content-Type: application/zip`, at most 4 GiB; a `Content-Length` over that answers 413 `body_too_large` before any byte is read, and a body that passes it while streaming is cut off the same way |
| `project` | Optional project id, as for an upload |
| `revision` | The label for `playwright` (1 to 120 characters); default `import-<UTC time>`, for example `import-20261216T044305Z`. A `bundle` names its own in `manifest.json`, so `revision` is refused for it |
| `dryRun` | `true`: every check and the conversion run; nothing is stored or published |
| `keep` | `true` (needs `dryRun=true`, else 400): the dry run's folder is kept for a staged publish |

## Steps

`adapters/http/import-routes.ts`, `application/import-archive.ts`, `adapters/imports/`.

1. **One at a time.** A second import while one is received, unpacked or sent answers 409
   `import_busy`; nothing of it is read.
2. **Receive.** The body goes to `staging/import-<random>/archive.zip` as it arrives, hashed
   with SHA-256. Nginx passes it unbuffered (`location /api/v1/imports/`: 4 GiB, 30 min).
3. **Unpack** (`zip.ts`, `unpack.ts`): the page reader's rules and sentences, ported. Every
   entry's central and local header is checked before any byte is inflated; `node:zlib`
   inflates each file to `files/`, stopping at the first byte past the declared size, and
   the CRC-32 must match. A refusal answers 422 `archive_refused` with the sentence.
4. **Convert** (`convert.ts`): the input starts at the archive's top, or in the one top
   folder that holds `manifest.json` (bundle), or the one folder everything sits in. The
   Playwright adapter reads that folder; the label comes from the query, never from Git. A
   Playwright product without a config name takes the `project` id, else the top folder's
   name, else `Playwright`. Their refusals answer 422 `bundle_refused`, naming archive paths only.
5. **Publish** (`startBundle` in `application/install-bundle.ts`): start, chunks and seal,
   as a push. Files are read from disk 8 MiB at a time. A seal refusal answers 422
   `bundle_refused` and the upload stays refused under **Uploads** on Home.
6. **Clean up.** The import's folder is removed when the request ends, whatever happened,
   unless a kept dry run holds it; the backend removes every `staging/import-*` folder, kept
   ones included, when it starts.

## Staged imports

`application/staged-imports.ts`. A dry run with `keep=true` answers `staged: { id, expiresAt }`
and leaves its folder (archive and unpacked files) in `staging/import-<random>/`.
`POST /api/v1/imports/staged/{id}` (owner: push token, or a session with CSRF; no body) then
publishes the converted bundle through steps 5 and 6 without the archive being sent again, and
answers 202 as an import does. The project and revision are the check's.

- **Single use.** The id is used up as publishing starts, whatever the seal says; a second
  request answers 410 `staged_import_gone`. So does one after 15 minutes; a timer removes the
  folder then. An id never kept, or kept before a restart, answers 404 `staged_import_not_found`.
- **One at a time.** While another import is received, unpacked or sent, 409 `import_busy`; the
  check stays usable.
- **Bounded.** At most three checks are kept; a fourth removes the oldest (410). Ids live in
  the backend's memory, so no migration: a restart forgets them and sweeps their folders.

## Answer

`contracts/schemas/import-response.schema.json`: `{ dryRun, upload?, archive, bundle, notes, staged? }`.
`archive` is the body's size and SHA-256; `bundle` the product name and revision, cases,
shots, boards, files and bytes; `notes` the adapter's sentences. A dry run answers 200 without `upload`. Otherwise 202 with
`upload: { id, state }` once the seal has started; `GET /api/v1/uploads/{id}` then reports
image checks and the published revision or the refusal, and Home lists it like any upload.

## Time limits

Node's `requestTimeout` is 30 minutes so this route can receive 4 GiB; every other route
keeps 5 minutes for its body through `adapters/http/body-deadline.ts` (408 `request_timeout`).
The route's socket may stay quiet for 30 minutes while the archive is unpacked and sent.
