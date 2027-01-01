# Data and services

Where an installation keeps its state, the optional PostgreSQL, S3-compatible and Redis
services (decision 026), migrations, and backup (decision 027). Each service is selected by
setting its variable; an empty value is unset, so Compose passes every name through
(`docker-compose.yml`, `.env.example`). Nothing falls back to another store.

| Data | Default | With the service |
| --- | --- | --- |
| Metadata (projects, revisions, uploads, blobs and images, reviews, token hashes, session hashes, organisations, people, roles, audit) | `backend/design.sqlite` on the volume | `BEETLE_DESIGN_POSTGRES_URL` |
| Committed files and thumbnails | `blobs/sha256/ab/cd/<hash>` on the volume | `<prefix>/blobs/<hash>` with `BEETLE_DESIGN_S3_BUCKET` |
| Pending sign-ins, session-start rate limit | Process memory | `BEETLE_DESIGN_REDIS_URL` |
| Upload and import staging, sample markers | Volume (`staging/`, `backend/`) | Volume, always |

Startup (`bootstrap/prepare.ts`, `wiring.ts`): an invalid setting exits 2 with one line
naming it; then each configured service is probed (`SELECT 1`, `HeadBucket`, `PING`), a
refusal (bad credentials, missing database, untrusted certificate) fails at once, anything
else is tried twice two seconds apart, then exit 1 with host and an error code. Messages
never repeat a URL, user, password, endpoint or server message. The log says where each kind
of state is kept. `SIGTERM` closes the HTTP server, Redis, then the database.

## Database

Code: `adapters/sqlite/`, `adapters/postgres/`, `bootstrap/database.ts`, `stores.ts`,
`postgres-config.ts`. Both databases hold the same tables; every port in `backend/src/ports/`
is asynchronous and has one adapter for each.

- **SQLite**: `node:sqlite`, WAL, `synchronous = FULL`, schema version `PRAGMA user_version`,
  now 26 (`migrations.ts`). Runs on the backend's main thread.
- **PostgreSQL**: `postgres://` or `postgresql://` URL, at most one query parameter `sslmode`.
  Any `sslmode` other than `disable` uses TLS and checks certificate and host name (private CA
  via `NODE_EXTRA_CA_CERTS`). `BEETLE_DESIGN_POSTGRES_SCHEMA` (default `public`) gives one
  schema per installation; the backend creates a missing one. Schema version in
  `beetle_design_migrations`, now 17 (= SQLite 26). Text columns use `"C"` collation; times are
  ISO 8601 text. Pool of 10, idle 30 s, 5 s wait; an unreachable database answers 500.
- **Migrations** (`migrations.ts`): an empty database gets the tables of version 25 (PostgreSQL
  16), then any later step; one at this release's version is left as it is. All in one
  transaction (SQLite `BEGIN IMMEDIATE`, PostgreSQL under a session advisory lock), so a failure
  leaves the previous release's schema. Startup stops, changing nothing, on a newer schema
  (`schema_newer`) and on one from before release 0.95.0 (`schema_older`): open that one once
  with 0.95.0, then update. A later step is appended to `laterSteps` in both adapters and must be
  transactional: no `VACUUM`, `PRAGMA journal_mode`/`foreign_keys` or `CREATE INDEX CONCURRENTLY`.
- **MCP sign-in**: `oauth_clients` and `oauth_authorizations` are in both databases, their
  import and backups; the daily pass that purges the audit list also drops expired
  authorizations and unused clients ([security](security.md#mcp-sign-in-oauth-21)).
- **Atomic writes**: a check that guards a write runs inside the store method's one
  transaction (PostgreSQL takes the schema's transaction advisory lock first). A review
  update is `UPDATE … WHERE version = $n` (`review_changed` on conflict).
- **Checking mark**: a seal sets `uploads.checking` only while the upload is open; expiry
  refuses only unmarked uploads in the same statement. Refusing, publishing or an
  installation fault clears it; startup clears leftovers.

## Blob storage

Code: `adapters/blobs/`, `bootstrap/blob-store.ts`, `s3-config.ts`. Settings:
`BEETLE_DESIGN_S3_BUCKET`, `_REGION` (required), `_ENDPOINT` (`https://` origin; `http://` on
a private network only), `_PREFIX`, `_FORCE_PATH_STYLE`. Credentials come from the AWS SDK
chain (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, roles). Needs
`HeadBucket`, `ListBucket` (`s3:ListBucket`, for keys under `<prefix>/blobs/`), `GetObject`,
`PutObject`, `DeleteObject`, `AbortMultipartUpload` on the prefix.

- **Publish** (`receive-chunk.ts`, under the hash's lock): hash the staged file, upload it
  (`PutObject` with `x-amz-checksum-sha256` up to 16 MiB, else multipart of 8 MiB parts),
  check the stored size, then record the blob. An object already there at that size is not
  written again. A failure answers 500, records nothing and keeps the staged file.
- **A design's files** (`application/design.ts`): 48 at once, each `HeadObject`, then `PutObject` with its checksum where
  it is missing. Once the version names them, only those that were there already are looked at again: one written just
  now is too new for the sweep.
- **Reads**: `HeadObject`, ranged and streamed `GetObject`. An image is served with one
  `GetObject`, which gives its length and bytes; the type is read from its first bytes, and a 304
  reads nothing from the store. **Removal** deletes objects nothing names; a missing object is not
  an error.
- **Unused-files sweep** (`application/sweep-unused.ts`, `bootstrap/unused-sweep.ts`): 30 s
  after start, then every 24 h, one run at a time, without delaying requests. A file is unused
  when nothing names it (the removal rule, `sqlite/orphans.ts`) and it is older than
  `BEETLE_DESIGN_BLOB_RETENTION_DAYS` (default 7, a whole number of days of at least 1; any
  other value stops startup): by its record's `created_at`, or for a file with no record, its
  modification time (`LastModified` in the bucket). It deletes blob and image records nothing
  names with their files; stored files with no record (a crash between storing and recording),
  listed from `blobs/sha256/ab/cd/<hash>` or with paginated `ListObjectsV2` under
  `<prefix>/blobs/`; and `staging/<upload>/` folders of uploads that are not open (refused,
  sealed, expired or unknown) whose newest file is older than the retention. It first expires
  open uploads past 24 hours, as an upload start does. Each blob is checked again and deleted
  under its hash's publish lock (thumbnails are recorded under it too); a missing file is not
  an error. A direction's files are named until it (or its project) is removed; the version it started from
  is an ordinary design version. Revisions are never deleted (old ones may
  [lose their pictures](#old-screenshots)), and nothing outside `blobs/` (the store in use) and
  upload folders in `staging/` is touched; other names there are skipped. Each run logs one
  JSON line `unused_files_sweep` with `count` and `bytes` for `unnamed`, `unrecorded` and
  `staging`, `expired`, `errors` and the first error's name.

## Old screenshots

Which screenshots are kept is an installation setting (`installation_settings`), changed by the
Owner and installation Admins on the Installation page: `newest` (each project's newest 20
versions of screenshots) or `all`. A new installation starts on `newest`; one that was upgraded from a
release without the setting stays on `all`. Code: `domain/screenshots.ts`,
`application/clear-screenshots.ts`, `adapters/{sqlite,postgres}/screenshot-store.ts`,
`adapters/http/screenshot-routes.ts`. Designs and directions are files, not screenshots, and keep
everything.

**Which versions keep pictures**: the newest 20 by arrival, "and always any version that an
unresolved comment or an approval refers to": the version of a comment that is open, reopened or fixed and not resolved (and the one
its fix names), and the version each approval not taken back was made on (`decidedOn`): newer
screenshots are [compared with it](review.md#approvals-and-newer-screenshots), also after a comment
ended the approval. Who wrote the comment does not matter.

**What clearing does**: sets `revisions.cleared_at` and deletes the version's `revision_files`
rows and its uploads' `upload_files` rows, all but the manifest's. The blob, image and thumbnail
records that nothing then names are deleted by the removals' rule (`orphans.ts`), and their files
under each hash's lock (`blob-lock.ts`), at once, not after the sweep's retention. So a picture
shared with a kept version, another project, a design, a direction or an upload still open or
refused stays. The version, its date, label, manifest, summary, review and "Built from" stay.

**When**: after a published upload, before each sweep run, and when the setting is turned on; one
run at a time. Each transaction takes at most 200 pictures of one version and yields, so requests
go on. The review is read before a version is marked, and the mark is refused in the transaction
if the review's version or the setting has changed since; that project waits for the next run. A
version marked but not finished (a restart) is finished by a later run while the setting is
`newest`. A comment made or a setting changed back after a version was marked brings nothing back.

**Cases**:

- A push while clearing runs: which files the installation lacks is read in the transaction that
  also names them for the open upload, so a picture is either kept for it or reported missing and
  sent again. A push never skips a file whose record was cleared.
- Opening or comparing: the revision answer has `cleared` (the time), no `files` and no `images`;
  the revision list and comparison index say `cleared` too. The page says "Its pictures were
  cleared on …" in Review, Matrix, Compare with design and as Before in a comparison, and offers
  no new comment or approval there.
- Judging: nobody can judge pictures that are gone, so `review.json` refuses a new comment or
  decision on a cleared version with 409 `pictures_cleared`, checked in the write's own
  transaction, so a clearing cannot slip between. What exists can still be changed, resolved
  included, and a decision withdrawn.
- A comment on a cleared version is resolved, which is final. An approval ended by a comment before
  releases kept its version may have lost its pictures; if the comment is deleted and a later
  screenshot has other bytes, it reads `approve-again`.
- The same pictures pushed, or imported from a `.zip`, again are stored again as a new version.

**Audit**: one `access` row for each change of the setting, and one `screenshots_cleared` row
per project and run ("Pictures cleared from 3 versions, 12.4 MB freed", by Beetle Design).

**Sizes**: `GET /api/v1/installation` answers the bytes of screenshots and thumbnails;
`GET /api/v1/installation/screenshots` how many versions clearing would take now and the bytes it
would free.

## Sign-in provider

`BEETLE_DESIGN_OIDC_API_AUDIENCE` (optional, network access) turns on
[service accounts](security.md#service-accounts): the audience of machines' client-credentials
access tokens, at most 512 characters and different from `BEETLE_DESIGN_OIDC_CLIENT_ID` (equal
leaves them off, and startup says so). The backend then reads the issuer's keys when a machine
calls, through `BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` when set; nothing is read at startup.

## Address for programs

`BEETLE_DESIGN_MCP_ORIGIN` (optional) is a second address of the same installation for MCP
clients and other programs, such as a private network name without a sign-in proxy
([rules](security.md#two-addresses-decision-028)). Whatever serves that name must reach the web
service and keep the `Host` header.

## Transient state

Code: `ports/transient-state.ts`, `adapters/transient/`, `bootstrap/transient-state.ts`,
`redis-config.ts`. A pending sign-in (5 minutes, at most 1,024 in memory) and the
`session-start` counter per address (1 minute). Refused bearer requests are counted the same way
(`bearer-failure`, per token, service account, unregistered machine or address). In Redis: `<prefix>:login:<SHA-256 of the
login cookie>` and `<prefix>:rate:session-start:<address>`, each operation one Lua script
(the callback takes a login once, only when the state's hash matches). Default prefix
`beetle-design:<12 hex of SHA-256 of BEETLE_DESIGN_ORIGIN>`. `redis://` or `rediss://`, database
`/0`–`/99`, no Cluster; needs `EVAL`, `DEL`, `HSET`, `HGET`, `INCR`, `PTTL`, `PEXPIRE`.

Losing it only restarts a sign-in under way. While Redis does not answer (commands fail at
once when disconnected, after 2 s otherwise) `POST /api/v1/session` and the OIDC start and
callback answer 503 `state_unavailable` with `Retry-After: 30`; every other route works. A browser
opening the OIDC start or callback (`GET` asking for `text/html`) gets 303 to
`/sign-in/unavailable?code=state_unavailable[&return_to=<site path>]` instead of the JSON, a web
page in the sign-in chrome that needs no session and no Redis: its **Try again** goes back to
sign-in start. API clients, and `POST /api/v1/session`, keep the JSON 503.

## Memory

The renderer's Node may use 19 % of its container's memory for its heap: a version of 3 MB takes about
80 MB once read, and two are held after a save. The backend is run with 512 MB, of which the image lets Node use 70 % for its heap. What it keeps to
answer faster is bounded so that all of it together stays under about 96 MB. The caches of design
review are bounded by the estimated bytes of what they hold, and keep only what was concluded from
a version (hashes, verdicts, names, what a screen draws by address, what a file breaks), never a version that was
read: that holds every element and JSON value parsed from its files. So a parsed file keeps no more than is asked
of it, and versions that leave out the same links hold one copy of each text. One answer, or one save of a design
of 1,400 files, needs up to about 100 MB while it is made; the first review answer after a start reads several
versions, and two may be under way at once. The check of a save, a version's ways and the comparison of two
versions each hold what they parsed until they end, about 35 to 70 MB for 1,400 files, so at most two of them run
at once and the others wait (`application/in-turns.ts`). A check reads each JSON file once.

The first review answer after a start is the slow one: it parses every version an approval was made at. Later
ones answer from what was concluded. So the backend works out the review of the five designs worked on last right
after it starts listening, at the version each opens at (`application/prepare-reviews.ts`), and logs
`reviews_prepared` when done. The cache of file texts holds 32 MB, enough for the versions one such answer reads.

That answer is mostly reads of stored files. A version's files are read 48 at a time (`textsOf` in
`application/design.ts`), and one that several ask for at once is read once, so a request that arrives while the
start is still preparing does not read them again. A design of 1,000 files with approvals at 9 versions takes about
2,000 reads: about 5 s at 50 ms a read, 12 s at 200 ms. The backend closes a connection that stays quiet for 30 s
while a `GET` is worked on, so this answer has to stay well under that. The list of Checks
(`GET …/versions/{v}/checks`) and design analysis may take longer: they [wait their turn](#busy-and-unavailable) and
the worker first reads a large new version. The worker counts each screen's content in a call of its own
(`countFields`, `worker/src/list.ts`) before the list is put together, as one call may take 30 s at most. A proxy in front has to allow for that; nginx gives a minute unless told
otherwise.

## Busy and unavailable

Code: `application/render-places.ts`, `worker/src/main.ts`, `web/src/features/design/analysis.ts`.

The backend asks the worker for at most eight list and analysis jobs at once. The next stand in line for 45 s and
are then told `renderer_busy`; the page and `beetle-design design checks` ask again (the command ten times), and a
Break UI run stays in line, its stream kept open. In the worker a job may wait for a page behind a comparison or a
pass for longer than the backend lets a connection be quiet (90 s), so while such a job is open the worker sends an
empty line every 15 s. It stops when a page has been held for five minutes, so a stuck renderer is given up, as is one
whose process no longer runs its timers. A job is also given up after ten minutes. Both, and a renderer that cannot be
reached or refuses the job, answer `analysis_unavailable` or `checks_unavailable`.

## Live updates

Code: `application/live-feed.ts`, `application/announced.ts`, `adapters/http/live-routes.ts`,
`contracts/src/live.ts`.

`GET /api/v1/projects/{p}/events` is a Server-Sent Events stream on which an open page hears that
the project's design changed. A message is one word and names nothing: `ready` (the stream is
open), `beat` (every 25 s), `design` (a version, a checkpoint's name, or who is editing),
`review` (comments, decisions, approvals, sorted breaks), `comparisons` and `directions`. The page
reads what it needs by the requests it has anyway, so the stream adds nothing a reader could not
ask for. Uploads are not told (they belong to no one project), nor screenshots' reviews.

A word is said after the write it is about has returned, by the stores themselves (`announced.ts`
wraps them where the backend is wired) and by the screen locks, so it is the same for the page, MCP
and the command. A write that fails or is refused says nothing. Words said within 100 ms go
together. The renderer returns comparison batches, so `comparisons` is
said at most every 15 s, and once more 5 s after they stop.

It takes a session that may read the project (no token), and asks again before every message
whether the session is live and still may: one that ended, or lost the project, gets its stream
closed within a beat. At most 4 streams a session and 32 in all (429 `too_many_streams`); a reader
that falls 16 KiB behind is dropped. When the server stops it ends the streams first, so no one
waits for them.

Who listens is held in the backend's memory, which one instance per installation makes enough
([decision 026](../decisions.md)). A second instance would not hear the first one's writes: it
would take PostgreSQL `LISTEN`/`NOTIFY` (a notification of project and word after each commit,
which every instance passes to its own readers), and SQLite installations stay at one. That is not
built.

## Moving to a service

The backend image carries offline tools, run with `docker compose run --rm --no-deps backend
node /app/<tool>.js` while `web` and `backend` are stopped. Both verify what they write and
never change the volume's SQLite file or blobs, so removing the setting goes back to the
installation as it was; data written after the move is lost on the way back.

- `import-sqlite.js` (`bootstrap/import-sqlite.ts`, `adapters/postgres/import-sqlite.ts`):
  needs the file at this release's schema and an empty PostgreSQL schema; copies every table in one
  transaction, checks row counts, review versions and upload links, then commits. Exit 0
  imported, 1 nothing written, 2 setting missing or wrong schema.
- `copy-blobs.js` (`bootstrap/copy-blobs.ts`): reads the database the settings select, copies
  every recorded blob unless the bucket has it at that size, reads each back to check size
  and SHA-256. Safe to rerun; exit 1 lists what to fix.

## Backup and restore

`/app/backup.js` and `/app/restore.js` (`bootstrap/backup.ts`, `restore.ts`, `archive-tool.ts`,
`adapters/archive/`) cover the default installation only: with a PostgreSQL URL or bucket set
both exit 2 naming the setting. The archive is an uncompressed tar on stdout or stdin
(`archive/tar.ts`: regular files, paths under 100 characters; the reader refuses absolute
paths, `..`, links and anything past the manifest's counts). Entries: `manifest.json` (format
1, release, schema, time, counts, bytes, the database's SHA-256), `backend/design.sqlite`, the
sample markers, and every blob the snapshot names. Not included: `staging/`, Redis, `.env`.

- **Backup**: `VACUUM INTO` a file under `staging/` (consistent while the backend writes);
  every named blob must be there at its size and is hashed as it streams; a mismatch or
  missing blob is exit 1 with incomplete output. The sweep may run meanwhile: it deletes only
  blobs nothing names, and leaves `staging/backup-*` alone.
- A clearing of [old screenshots](#old-screenshots) or a removal may run meanwhile too: before
  the snapshot, every stored blob is hard-linked into `staging/backup-<id>.blobs/` and read
  from there, so a file deleted during the backup is still in it (no extra space but for files
  deleted meanwhile; the folder goes when the backup ends, and one a killed backup left is
  removed by a backup started a day later). A volume without hard links has no such
  protection: there a clearing can fail the backup, which is then run again. A restored backup
  has the pictures and the setting it was taken with.
- **Restore**: refuses (exit 2) a volume with anything under `backend/` or `blobs/`, or a newer
  schema or one from before release 0.95.0 (restore that one with 0.95.0). Writes to
  `staging/restore-<id>/`, checks hashes, `PRAGMA quick_check`, schema and
  counts, then moves blobs, markers and last the database into place; a failure removes the
  work folder (exit 1). No `--replace`.
- **Going back after an upgrade**: restore the backup and start the previous release's images
  by digest from its `beetle-design.env`.

## Comparison worker

The worker sends only drawing verdicts during comparison. After all comparisons for
a save, including earlier approvals, the backend requests missing Checks and Styles in use.
Explicit comparisons do not schedule Checks. Viewers can still request individual
checks. The worker asks for existing names a hundred checks at a time, up to 400 names, and makes the missing ones
while it asks about the rest (`worker/src/lines.ts`). What it reads of a whole screen for Break UI it reads on the page
kept for requests, so that no other page is handed the whole version. The first state of every screen and
component page is checked before the rest of any, so that what is wrong with a shared piece shows first. A screen
someone has open goes before all of it, in the comparison, the pass and Matrix's pictures alike
(`worker/src/open-screens.ts`): a page that asks for a check or for Break UI of a screen has it open, for ten minutes after. Whether a
state loads is learnt by drawing it for its check.

The worker draws on several browser pages at once: one for each processor its container may use, up to
eight, and one more kept for requests someone waits for (`worker/src/turns.ts`, `lanes` in
`worker/src/meter.ts`). A container with less than two CPUs or 1 GiB draws on one page, and no further page is
taken while the processes hold two thirds of the memory limit. This controls new work; it does not release
memory Chromium already holds. Each drawing is a turn of its own. One page draws both sides of a comparison,
one after the other. A comparison draws each state once before any a second time, in another theme or size: where the first
differs the others are left out. Most differ by what was read of the page, and no picture of them is taken then; their
check takes it, on the one drawing it needs. Requests someone waits for go before the pass, and only one project's pages are open
at a time. A check that fails beside others is tried once more by itself. What failed or was stopped loses its
page; the browser is started anew only when it does not answer. Break UI draws as many pages at once and
releases each between drawings; its result does not depend on the order in which they finish. For a design of several hundred states, give the worker four CPUs
and 3 GiB.

A drawing is named by what it can read, not by its version (`web/src/features/design/drawnFrom.ts`): its markup, the
components it places, the style rules that can apply, the content its markup names, the defaults of that content,
the tokens any of these names, theme, size and state. A comparison whose sides have the same name is the same without a
drawing (`sameInputs`), and checks and pictures of a drawing with a known name are taken from the cache. A check's
name has all the tokens in it as well, as it may offer any of them in place of a value. So
a save draws only the states it can have changed. A page that writes characters as numbers (`&#…`)
counts as reading the whole version. The renderer's own part of the name covers the browser, the fonts and the frame's
script: a release that changes none of them keeps every picture.

The worker stores up to 64 MiB of private check and style results on its disposable
SQLite volume, including estimated entry overhead. Keys include the project and
renderer setup, exact frame inputs, profile, state, viewport and measurement mode.
A new stamp can reuse identical inputs. The worker rebuilds the names for
the current stamp and validates the results again. A missing or invalid entry
requires a new measurement. An identical saved drawing can also supply a new
version's preview address without a redraw. The sweep links narrow views of
secondary themes even when those combinations need no colour check. Opening a screen's states
(`coverage` in `web/driver.ts`) takes turns of about 10 seconds, so a screen of many states stays inside the
browser's 25 s limit and other work can have the page between turns. Once checks finish,
the worker prepares missing Matrix previews on the same pages. The five designs worked on last are queued at every
start: a release that draws differently leaves no saved picture that fits.

The worker keeps the last four Checks lists in memory, each with the names it was made from. When the same version is
asked again with the same kept results, ways and sorting, it answers without a page: only the names are
looked up again.

Only requested Break UI runs generate stress fixtures. A 4 MiB in-memory
cache holds baseline findings and geometry by renderer setup, input stamp, state,
payload and size. Eviction causes the baseline to be measured again.

A successful design append or adoption schedules work in `render-queue.sqlite` on the
backend volume, including when the main store uses PostgreSQL. A newer save replaces
automatic work for that project after a 600 ms debounce. The queue reads the head against
the preceding named version (otherwise the previous checkpoint), then earlier approved
screens. Requests for version differences also schedule explicit pairs, including directions.
Each pair stores the two immutable version IDs resolved for the response, even when asked for
`head`. Among jobs ready to run, the head's comparison goes first. A retry delay leaves
the queue available to ready pairs; no pair starts while a saved head is in its debounce. A save stops a running pair for the same project,
which resumes later from its saved results.
The backend runs one job at a time, with no limit on how long a job takes. It is stopped when nothing
has arrived from the worker for five minutes; the worker sends what it has drawn about every two
seconds, and says it is at work after a check that failed. A job is dropped after three tries in a
row that saved no result: a try that saved any starts the count over, and the next one asks for
those results instead of drawing them again.
A renderer write waits for its socket callback. Closure during a write rejects the request,
including a quiet timeout while the socket is full, so the queue can advance.
Startup warming skips a persisted automatic job for the same project, preserving its retry
count and deadline. An explicit pair alone does not prevent warming the head.
The queue persists IDs. The design and its saved results remain authoritative after a restore.

The worker receives the two versions and candidate screens over a private Unix socket.
It looks up batches of 128 drawing names, starts Chromium only on a miss, and stops at the
first difference for each candidate. Only identical drawing inputs reuse a cached side.
The socket reader scans each incoming chunk once and joins a message at its newline.
Each version sends components, CSS, tokens and schema to the driver once. Chromium Headless Shell keeps
separate browser contexts for the two sides. Each page keeps its version's shared inputs.

Between comparison steps the second page serves Break UI while the first runs
individual Checks and Styles in use. Coverage and uncached previews reserve
either idle page. A busy frame can block even a read of its driver's inputs.
Coverage reads only the states whose answer the worker does not remember. After two priority
requests pass a waiting job, the oldest eligible job runs first. A request can
still use a spare page while the oldest job needs the busy page. This fallback
stops at a waiting comparison or project change. A reservation lasts through
the final read, measurement or capture.
A comparison or a project change waits for both pages to finish. A check command timeout discards only that page's context (`counts.pagesDiscarded`).
A failed discard or another operation failure retires the browser once both pages are free. Concurrent
jobs share the container CPU and memory counters, so their readings overlap.
The worker allows a Checks call the same 30 seconds as its frame. Other browser
commands keep their 25-second deadline. The worker records command timeouts under
`counts.checkTimeouts` and `counts.browserTimeouts`. A timeout leaves the result missing.

For each component dictionary the worker can clone the last
screen's expanded, sanitized DOM when both source and path match. The clone precedes
content and state binding, so every drawing still uses its own inputs. The size scan
also records the positions of bindings and outer lists. Clones resolve those positions
before adding any rows. Each row binds its own content and nested lists. A screen over
1 Mi characters, an expanded tree over 25,000 descendant nodes or 6 Mi characters of
names and values, or a tree containing an HTML template bypasses this cache.
Subsequent draws pass data to a fixed browser function. The isolated renderer requests
collection every 12 draws and sets V8 old space to 96 MiB. Neither setting caps total process memory.
The worker keeps up to 256 MiB of PNGs and fingerprints on its own volume, scoped by project,
Chromium version, architecture, the flags that change a drawing (`DRAWN_WITH`), font manifest and driver. This cache contains private images.
It is disposable and excluded from backups. Eviction is by recency, independent of project
deletion. Remove the drawings volume while stopped to purge all cached images.

The worker draws missing sides concurrently. It captures each newly drawn current
surface once and uses that PNG for both previews and any pixel comparison.
An earlier drawing needs pixels only for a pixel comparison or a preview request.
If only a fingerprint is saved, the worker verifies it on redraw before attaching pixels.
On a first save or a combination skipped by comparison, the background pass can
fingerprint and capture a missing drawing through the ordinary comparison path
before measuring Checks, Styles in use and the Break UI baseline on the same page.
A saved fingerprint alone cannot supply a live DOM. Uncached checks then load
their own page. Captures made after Checks have separate keys and cannot supply
comparison evidence. Checks can prepare up to eight distinct finding anchors per
drawing, stopping after the first scroll. Incomplete images, variants and additional
marked views can be requested on demand.

A project reader's session can request `GET /projects/{project}/design/versions/{version}/preview`
with `skin` and a maximum pixel `width`. Add `screen`, `state`, `profile` and `viewport` for a
specific view, and `direction` for a variant. The backend resolves the authorized manifest and
returns a private picture, which a browser keeps for a week: a version never changes. Up to 640 pixels
wide it is one WebP, whatever smaller width was asked for; wider it is a PNG. The worker holds one parsed preview version for up to 15 idle
seconds. A persistent 4 MiB index maps addresses to image IDs and optional rectangles.
The disposable worker cache uses SQLite WAL with normal synchronization.
A separate 128 MiB disk cache holds the WebP pictures. Both limits cover entry
data and estimated overhead, excluding SQLite storage overhead. A small image can
survive eviction of its original. Larger requests use the original at the saved
viewport, with no upscaling. A preview cannot write comparison results.

The backend admits up to 128 cache reads independently of 32 captures. Six reads
and one capture can run at once. Each queue skips disconnected waiters. After a
miss the backend resolves the manifest again and the worker rechecks the cache.
The worker can link a matching original or thumbnail by exact frame inputs
before reserving a browser page. On-demand captures also save a thumbnail,
including separately scrolled pictures. Small requests use the same resizing
path on first and subsequent reads.

The bundled image records its Headless Shell version at build time. Saved
pictures can be read after restart before Chromium starts. The first launch
verifies the reported version. A custom browser identifies itself on first use.
One Chromium process serves the drawings, switching projects with a fresh profile.
The worker asks for blob contents only on an input miss. A marked preview locates its
element once, scrolls if needed and returns up to 32 outline rectangles. When the page
moves, the worker keys the scrolled PNG separately and replaces the frame before its next draw.

A fingerprint has a `visible` and a `guard` part ([what counts](web.md#approvals-and-what-can-be-seen)). Pages
with equal `visible` parts are the same; with different ones their screenshots are compared only where
the `guard` parts are equal, else they differ. At most
256 RGBA channel values may differ, each by at most 2 out of 255. Missing drawings produce
no verdict. The worker ships Noto and Liberation fonts and draws
text without hinting, so that lines are as wide as in a reader's browser. Platform-specific system fonts
can still produce different layouts on other machines.

### Where a job spends its time

The parts of `draw.load` have the prefix `draw.load.`. A successful in-place change has
`reuse`. A redraw has the following parts, in order.

| Part | Work |
|---|---|
| `prepare`, `reset` | Check for in-place reuse, then clear previous conditions and set up the still page |
| `styles` | Set the theme and install the design and component sheets |
| `parse`, `expand`, `remember` or `clone` | Make and index the template on a miss, or copy an existing template |
| `bind` | Bind rows and content |
| `compact` or `whole` | Time spent reducing inactive branches or deciding to keep the full page for comparison or Checks |
| `replace` | Replace the DOM and release the old tree |
| `open`, `conditions` | Position cells, open the state and apply viewing conditions |
| `animationQuery`, `hold` | First animation lookup, which can force style and layout, then finish or pause animations |
| `finish` | Restore scroll position and record the drawing |

For either path, `overhead` is the remainder of the driver's load timer outside those steps.
It includes frame readiness, sizing and message delivery. The driver's load starts after decoding
the payload and ends before reading the fingerprint. A browser can defer style or layout work
until a later step needs it. The times say where the worker waited.

Within `check.accessibility`, the worker times preparing the page (`.prepare`), running the rules
and collecting findings (`.rules`), and putting the nodes back (`.restore`). These three times
are already included in the accessibility total.

The worker writes one JSON line to its log when a job ends, and one a minute while it runs (`worker/src/meter.ts`).
`state` is `running`, `done`, `failed` or `stopped` (a newer save replaced it, or nobody waits any more).
Previews and single checks are logged only when they fail or take two seconds or more.
Stage times include both sides and can sum to more than elapsed time. Overlapping
intervals count once when working out the remaining time in `other`.

| Field | Says |
|---|---|
| `kind` | `comparison`; `checks`, the pass over missing results; `break`, `check`, `coverage`, `board` for one asked for; `preview` |
| `project`, `version`, `against`, `screen` | What it is about |
| `ms`, `other` | The time so far, and the part no stage accounts for |
| `counts` | Comparison: `states`; `drawings` (a state in one content, theme and size), of them `drawingsKnown` (answered before), `drawingsSkipped` (their state was found to differ or not to load), `same` (of them `sameInputs`, not drawn), `hidden` (the same, with a change out of view), `different`, `notLoading`, `failed` (left for a later try). Checks: `checks`, `checksKnown`, `checked`, `checksReused`, `sharedDrawings` (new comparison sides measured on the same page), `previewsLinked`. Break UI: `baselines`, `baselinesReused`, `fixtures`. Pictures: `picturesDrawn`, `picturesReused` (from the cache), `picturesDrawnAgain`. `browsers` started, `payloadKiB` sent to them |
| `stages` | How often, the total and the longest, in ms: `draw`, `capture`, `styles` (every element's final styles, where two drawings look the same), `decode`, `pixels` (comparing them), `check`, `look`, `inputs` (stamps and content fields), `garbage` (collection), `resize`, `browser` (starting and closing), `payload` (making the page's input), `plan` (reading both versions), `cache` (its database), `scale`, `backend` (asking for and handing over results), `waiting` (another job has the browser), `matrix` (elapsed time preparing remaining previews after checks, including drawing, capture and scaling) |
| `within` | Parts of a stage, not added again: `draw.load`, `draw.fingerprint`; `check.accessibility`, `check.layout`, `check.styles`, `check.tokens`, `check.motion`, `check.baseline`, `check.gather`; `break.baseline`, `break.fixture` |
| `cpu` | ms of processor time: `all` in the container, `node` in the worker's own process (the rest is Chromium), and `held` back by the CPU limit |
| `memory` | MiB: `own`, what the processes hold; `now`, with files kept in memory, which can go; and the container's `peak` since it started |

The backend writes a `render_job` line for each try of a queued job (`bootstrap/render-log.ts`): `version`, `against`,
`result` (`done`, `replaced`, `again` after a failure, `dropped`), `try`, results `saved`, `waitedMs` in the queue,
`ms`, and `totalMs` since the version was first asked for, over all its tries. A version's total covers the comparison,
earlier approvals and its missing checks.

The required worker container runs without IP networking or application secrets. Compose
limits it to two CPUs, 1 GiB and 512 processes and threads. The Chromium sandbox needs Linux
user namespaces and `renderer-seccomp.json` beside the Compose file: the
[Playwright profile](https://playwright.dev/docs/docker) with `chroot` allowed. The profile denies
`clone3` with ENOSYS so glibc falls back to `clone`. The worker
asks Chromium to close, kills it after 2 s without an end, and starts the next only then.
See [worker/CONTEXT.md](../../worker/CONTEXT.md) for the package and development entry.
