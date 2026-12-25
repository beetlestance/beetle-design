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
  now 21 (`migrations.ts`). Runs on the backend's main thread.
- **PostgreSQL**: `postgres://` or `postgresql://` URL, at most one query parameter `sslmode`.
  Any `sslmode` other than `disable` uses TLS and checks certificate and host name (private CA
  via `NODE_EXTRA_CA_CERTS`). `BEETLE_DESIGN_POSTGRES_SCHEMA` (default `public`) gives one
  schema per installation; the backend creates a missing one. Schema version in
  `beetle_design_migrations`, now 12 (= SQLite 21). Text columns use `"C"` collation; times are
  ISO 8601 text. Pool of 10, idle 30 s, 5 s wait; an unreachable database answers 500.
- **Migrations**: all missing steps in one transaction (SQLite `BEGIN IMMEDIATE`, PostgreSQL
  under a session advisory lock). A failure leaves the previous release's schema; a newer
  schema stops startup (`schema_newer`). A step must be transactional: no `VACUUM`,
  `PRAGMA journal_mode`/`foreign_keys` or `CREATE INDEX CONCURRENTLY`.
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
  is an ordinary design version. Revisions are never deleted, and nothing outside `blobs/` (the store in use) and
  upload folders in `staging/` is touched; other names there are skipped. Each run logs one
  JSON line `unused_files_sweep` with `count` and `bytes` for `unnamed`, `unrecorded` and
  `staging`, `expired`, `errors` and the first error's name.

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
  every named blob must be on the volume at its size and is hashed as it streams; a mismatch
  or vanished blob is exit 1 with incomplete output. The sweep may run meanwhile: it deletes
  only blobs nothing names, and leaves `staging/backup-*` alone.
- **Restore**: refuses (exit 2) a volume with anything under `backend/` or `blobs/`, or a newer
  schema. Writes to `staging/restore-<id>/`, checks hashes, `PRAGMA quick_check`, schema and
  counts, then moves blobs, markers and last the database into place; a failure removes the
  work folder (exit 1). No `--replace`.
- **Going back after an upgrade**: restore the backup and start the previous release's images
  by digest from its `beetle-design.env`.
