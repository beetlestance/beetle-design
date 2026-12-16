# Imports as built

Status: current. Part of [what is built](README.md). Decision
[020](../decisions/020-http-only-operation.md) (proposed) and the
[HTTP-only plan](../plans/active/http-only.md), step 2. The command line still exists.

`POST /api/v1/imports/{format}` takes a .zip and publishes it through the upload steps.
It is the one place the server unpacks an archive; the page's **Upload a bundle** still
unpacks in the browser ([decision 017](../decisions/017-browser-zip-upload.md)).

## Request

| Part | Rule |
| --- | --- |
| `format` | `bundle`, `beetle-lab` or `playwright`; anything else 400 `invalid_request` |
| Credentials | The upload routes' rule: push token, or a session with CSRF and the exact `Origin` |
| Body | `Content-Type: application/zip`, at most 4 GiB; a `Content-Length` over that answers 413 `body_too_large` before any byte is read, and a body that passes it while streaming is cut off the same way |
| `project` | Optional project id, as for an upload |
| `revision` | The label for `beetle-lab` and `playwright` (1 to 120 characters); default `import-<UTC time>`, for example `import-20261216T044305Z`. A `bundle` names its own in `manifest.json`, so `revision` is refused for it |
| `boards` | `beetle-lab` only: a folder inside the archive, from its top, with board exports |
| `dryRun` | `true`: every check and the conversion run; nothing is stored or published |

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
   folder that holds `manifest.json` (bundle) or `baselines/` (Beetle Lab), or the one
   folder everything sits in. The Beetle Lab and Playwright adapters, copied from `cli/`,
   read that folder as the command line reads a local one; the label comes from the query,
   never from Git. A Playwright product without a config name is the top folder's name, or
   `Playwright`. Their refusals answer 422 `bundle_refused`, naming archive paths only.
5. **Publish** (`startBundle` in `application/install-bundle.ts`): start, chunks and seal,
   as a push. Files are read from disk 8 MiB at a time. A seal refusal answers 422
   `bundle_refused` and the upload stays refused under **Uploads** on Home.
6. **Clean up.** The import's folder is removed when the request ends, whatever happened;
   the backend removes any `staging/import-*` folder a crash left when it starts.

## Answer

`contracts/schemas/import-response.schema.json`: `{ dryRun, upload?, archive, bundle, notes }`.
`archive` is the body's size and SHA-256; `bundle` the product name and revision, cases,
shots, boards, files and bytes; `notes` the adapter's sentences (the command line's
`--dry-run` lines). A dry run answers 200 without `upload`. Otherwise 202 with
`upload: { id, state }` once the seal has started; `GET /api/v1/uploads/{id}` then reports
image checks and the published revision or the refusal, and Home lists it like any upload.

## Time limits

Node's `requestTimeout` is 30 minutes so this route can receive 4 GiB; every other route
keeps 5 minutes for its body through `adapters/http/body-deadline.ts` (408 `request_timeout`).
The route's socket may stay quiet for 30 minutes while the archive is unpacked and sent.
