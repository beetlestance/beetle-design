# System

What is built now: the D0 walking skeleton. Each page names the code it describes and
changes in the same commit as that code ([decision 009](../decisions/009-documentation-structure.md)).
Future work is in [plans](../plans/README.md).

## Installation

`docker-compose.yml` and `.env.example` at the root ([decision 013](../decisions/013-compose-installation.md)).

| Service | Image target | Does |
| --- | --- | --- |
| `setup` | `backend` | One-shot, no network: creates `data/backend/` and migrates `design.sqlite`, then exits |
| `backend` | `backend` | Fastify on 4571, internal network only; healthy when `/api/v1/health` answers |
| `web` | `web` | Nginx on 8080, published at `127.0.0.1:4570`: the built web app, `/api/` to the backend |

Every service is read-only, drops all capabilities, has no new privileges, a 16 MiB `/tmp`
and CPU, memory and process limits. Data lives in the named volume
`beetle-design-<instance>-data`, owned by the image's `node` user (1000).

## Supply chain

- `.github/workflows/ci.yml` pins every action by commit SHA; checkouts keep no credentials
  and the workflow token is read-only. `npm ci --ignore-scripts` everywhere: `sharp` and
  `esbuild` ship prebuilt platform packages, so no install script runs.
- The `Dockerfile` pins base images by multi-arch digest (amd64 and arm64). Runtime images
  apply Alpine's published fixes at build time; the backend image has no npm, npx,
  corepack or yarn. The web image uses nginx mainline (1.31).
- `ci/supply-chain` (not a required check yet) runs `npm audit --omit=dev
  --audit-level=high`, writes a CycloneDX SBOM per image with a digest-pinned Trivy and
  uploads them as the `sbom` artifact, then fails on fixable HIGH or CRITICAL findings.
- `.github/dependabot.yml` proposes weekly updates for actions, npm packages and images.

## API

Operations are listed in `contracts/operations.json`; bodies follow `contracts/schemas/`.

| Operation | Answer |
| --- | --- |
| `GET /api/v1/health` | `{ status: "ok", version, schema }` |
| `POST /api/v1/session` | Same-origin exchange (below). Sets the session cookie; answer `{ csrf, expiresAt, access }` |
| `GET /api/v1/session` | Session. The same answer again, so a reloaded page gets its CSRF token; never mints a session |
| `DELETE /api/v1/session` | Session and CSRF. Signs out this browser only |
| `GET /api/v1/projects` | Session. `{ projects: [{ id, name, createdAt, latest }] }`; `latest` is the newest revision with its counts, or `null`; most recent activity first |
| `POST /api/v1/uploads` | Push token. Body: every file's path, size and SHA-256. Answer: upload id, the hashes not stored yet, `chunkSize` (8 MiB) |
| `PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` | Push token. One chunk as `application/octet-stream`. Answer: bytes received, `complete` |
| `POST /api/v1/uploads/{id}/seal` | Push token. Quick checks, then 202 with the upload's status while images are decoded |
| `GET /api/v1/uploads/{id}` | Push token. `open`, `checking` with images checked of total, `sealed` with the revision, or `refused` with the reason |
| Anything else | 404 `{ error: "not_found", message }` |

Every response is `no-store`. A request whose `Host` is not the configured origin's host
(`BEETLE_DESIGN_ORIGIN`, default `http://127.0.0.1:4570`) or the internal listen address
gets 403 `host_not_allowed`, which blocks DNS rebinding. A repeated `Host` or `Origin`
header answers 400 `duplicate_header`; headers over 16 KiB answer 431 `headers_too_large`.

Errors carry fixed codes and sentences only, never exception text, paths or stacks
(`backend/src/adapters/http/http-errors.ts`): `body_too_large` (413), `unsupported_media_type`
(415), `invalid_request` (400, also for bad JSON) and `request_timeout` (408). Unexpected
errors are logged and answer 500 `internal_error`.

Socket limits (`serverLimits` in `server.ts`): a whole request within 5 minutes, so an 8 MiB
chunk needs about 28 KB/s; headers within 10 s; a silent connection closes after 30 s;
keep-alive 5 s, at most 1,000 requests per connection and 64 connections at once.

## Browser sessions

[Decision 015](../decisions/015-browser-sessions.md). Every browser route needs a session;
upload routes need the push token instead; health needs neither.

- **Exchange.** `POST /api/v1/session` with `X-Beetle-Design: session`, the exact origin as
  `Origin` and `Sec-Fetch-Site: same-origin`. Each exchange mints a new 256-bit token in
  the `bd_session` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/api/`, `Secure` on HTTPS,
  8 hours). Only its SHA-256 is stored. The CSRF token is derived from the session token.
- **Writes** from a browser also need `X-CSRF-Token` and the exact `Origin`; any request
  with `Sec-Fetch-Site` other than `same-origin` is refused. A cookie sent twice is ignored.
- **Access.** `BEETLE_DESIGN_ACCESS=local` (default) needs a loopback origin and bind, and
  the exchange needs nothing more. `network` needs an `https://` origin, and the exchange
  needs a pairing code from `docker compose run --rm setup pair`: one code at a time, used
  once, valid 10 minutes. Setup and the backend refuse a non-loopback origin or bind
  without `network`.
- **Limits.** 10 exchanges a minute per client address (nginx sets `X-Real-IP`). Codes:
  `session_required` or `pairing_required` (401), `exchange_refused`, `pairing_invalid`,
  `csrf_invalid`, `cross_site` (403), `too_many_attempts` (429).

## Uploads

`beetle-design push` and any other client use the same steps:

- **Start.** The file list must include `manifest.json` (at most 16 MiB) and no image over
  40 MiB; paths are relative and stay inside the bundle. Open uploads older than 24 hours
  are refused and their staging is deleted when the next upload starts.
- **Chunks.** Bytes go to `staging/<upload>/<hash>.part`. A chunk must start at or before
  the bytes already received; an overlapping resend is accepted if the overlap matches
  (`chunk_conflict` otherwise), a gap answers `offset_mismatch`. When the file is complete
  its SHA-256 is checked (`hash_mismatch` drops it) and it is renamed to
  `blobs/sha256/ab/cd/<hash>`. Blobs are written once and shared by every revision.
- **Seal.** Refuses with `upload_incomplete` until every file has arrived. Then, in the
  request, checks the manifest against its schema; that every shot and board file was
  sent, shot hashes match, ids are unique and no unnamed file was sent; that every image
  has a PNG header no larger than 16,384 px per side, and shots have the size the manifest
  gives. Any problem answers 422 `bundle_refused` with a sentence naming the file and the
  value found.
- **Decode.** Otherwise the seal answers 202 `checking` and the backend decodes, in the
  background, every image it has not decoded before, with `sharp` (libvips), one at a
  time: every pixel is read, and any decoder error or more than 16,384² pixels refuses the
  whole bundle naming the file. Each decoded image gets one WebP thumbnail that fits in
  480 × 4,096 px; the image's size and its thumbnail are recorded in `images`, so an image
  shared by later revisions is never decoded again. Clients poll `GET /uploads/{id}`.
- **Publish.** When every image is decoded, one transaction creates the project (id from
  the product name unless the upload names one) and the revision with its counts: cases,
  shots, skins, viewports, boards, scanned shots, findings and expected shots missing.
  Pushing the same manifest again returns the latest revision unchanged. A refused
  upload keeps its reason.

Checking runs in the backend's memory. If the backend restarts mid-check the upload is
`open` again; sealing it again resumes, decoding only what was not yet recorded.
Measured on Beetle Lab's suite: a first push of 613 images took 22 s in all on the
backend's one CPU, peak 186 MiB, 10.8 MB of thumbnails ([evidence](../evidence/2026-12-13-image-checks.md)).

Writes need the push token as `Authorization: Bearer`. `docker compose run --rm setup
token` creates one, prints it once and invalidates the previous one; only its SHA-256 is
stored. Known gaps: thumbnails are made but not served yet (the viewer port serves them),
and refused uploads are not listed on Home yet.

## Database

SQLite through `node:sqlite`, WAL, `synchronous = FULL`. The schema version is
`PRAGMA user_version`, now 4: `projects`, `push_tokens`, `blobs`, `uploads` (with the
revision a sealed upload published), `upload_files`, `revisions`, `revision_files`,
`images`, `sessions`, `pairing_codes`. `setup` applies missing steps, each in one
transaction; the backend refuses to start on a database behind or ahead of its release.

Known gap: the database runs on the backend's main thread; the plan's single owner worker
thread is still to come.

## Command line

`cli/`, built into `dist/cli/beetle-design.js`:
`beetle-design push <adapter> <folder> --to <url> [--project <id>] [--dry-run]`, token from
`BEETLE_DESIGN_TOKEN` or `--token-file`. `--dry-run` builds and checks the bundle, prints its
counts and sends nothing.

| Adapter | Reads |
| --- | --- |
| `bundle` | A folder with `manifest.json` and the files it names |
| `beetle-lab` | Beetle Lab's `web/visual`: `baselines/<skin>/…/<case>-<viewport>.png`, the `CASES*.md` lists (`[x]` captured, `[!]` known issue, `[ ]` not written; Board, note, `D P T U` viewports), `dist/a11y/raw/*.json` as scans and findings, and with `--boards <folder>` board exports named by the slug of the Board column, as Beetle Lab's gallery names them |

The Beetle Lab adapter matches a shot to a case by exact id; a captured case missing from the
lists becomes an `unlisted` case with no expected viewports. A scan result for a capture
with no baseline is counted and left out. The revision is the suite's Git commit (with
`-dirty` for local changes) unless `--revision` is given, and `generatedAt` is the newest
input's time, so pushing unchanged inputs again sends nothing and adds no revision.

The client checks the manifest and that every named file
exists before sending anything, hashes every file, sends only what the installation lacks,
retries a missing answer or server error three times, and prints counts as it goes and the
revision's summary at the end. A refusal prints its code and reason and exits 1.

## Web

Home only. It fetches the project list and checks it against the contract:

- no answer for 400 ms: the line "Opening projects";
- no projects: the first-run card with the two commands to push a bundle, each with a
  copy button; the sample arrives in a later D0 task;
- projects: name, revision label and arrival time, then cases, shots, expected shots
  missing (in the warning colour), scanned and not scanned shots, and findings;
- no answer, or an answer that breaks the contract: the banner "Beetle Design is not
  answering" with **Retry**.

Nginx sends a strict CSP (`default-src 'self'`, no inline script, no eval), `nosniff`,
`frame-ancestors 'none'`; hashed assets are immutable and `index.html` is `no-cache`.
Schema checks are precompiled Ajv code, so neither the page nor the backend compiles code
at run time.
