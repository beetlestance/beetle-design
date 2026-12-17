# External services together, 2026-12-18

Beetle Design 0.9.0 (release commit `3097aac`), the built backend (`npm run build`,
`dist/backend/*.js`) run directly with Node 24.24.0 on macOS arm64, listening on
`127.0.0.1:14571`. Services: disposable containers from the images CI pins in
`.github/workflows/ci.yml`, on loopback ports only, removed with their images afterwards.

| Service | Chainguard image, digest as pinned in `ci/s3`, `ci/redis`, `ci/postgres` | Version |
| --- | --- | --- |
| PostgreSQL | `postgres` `sha256:bf999f3a…` | 19.0 |
| S3-compatible | `minio` `sha256:2ef0154c…`, bucket `beetle-design`, prefix `fixture/` | RELEASE.2026-12-14 |
| Redis-compatible | `valkey` `sha256:4659b44c…`, with a password | Valkey 9.2.2 |

A small driver made every request over HTTP the way a client does: a browser session from
`POST /api/v1/session`, a push token from `PUT /api/v1/push-token`, pushes through
`/api/v1/uploads`, and every image and thumbnail of every revision fetched from
`/api/v1/blobs/{sha256}` and its SHA-256 compared. Fixture passwords existed only in the
containers and the shell; no output printed one.

## 1. The existing installation (SQLite and the data volume)

Default settings. First start: schema 0 → 10, sample installed (`sample-1`). Then:

| Step | Result |
| --- | --- |
| Push `sample-2` (`tools/sample/build.ts --next`) to project `sample` | 19 files listed, 4 missing (the rest deduplicated), sealed |
| Push `smoke-1` (two shots) to project `smoke` | 3 of 3 missing, sealed |
| A comment on each project's review | `sample` `"v0"` → `"v1"`; `smoke` `"v1"` |
| Snapshot | 2 projects, 3 revisions, 2 reviews at v1, 76 image and thumbnail fetches, 0 wrong |

Blobs on the volume: 49 files.

## 2. Migration

Backend stopped (`SIGTERM`). The SQLite file copied to `design.sqlite.bak`.

| Step | Settings | Result |
| --- | --- | --- |
| `copy-blobs.js` | `BEETLE_DESIGN_S3_*` only | `49 blobs: 49 copied … Every blob is in the bucket and verified.` exit 0 |
| `copy-blobs.js` again | same | `0 copied, 49 already there`, exit 0 |
| `import-sqlite.js` | `BEETLE_DESIGN_POSTGRES_*` only | schema 0 → 1; 167 rows in 14 tables; `row counts, 2 review versions and revision links match`, exit 0 |
| `import-sqlite.js` again | same | `Nothing was imported: … table projects is not empty`, exit 1 |

The SQLite file's SHA-256 was the same before the import and after the whole run.

## 3. All three together

Started with all three settings. The volume's `blobs/` was moved aside for this phase, so any
blob served could only come from the bucket. Startup log:

```text
Blobs are stored in S3-compatible storage: bucket "beetle-design" at http://127.0.0.1:19000, prefix "fixture/".
Sign-in transactions and rate limits are kept in Redis: redis://127.0.0.1:16379/0, prefix "beetle-design:cd2097582b17:".
Metadata is stored in PostgreSQL: postgres 127.0.0.1:15432/beetle_design, schema "beetle_design".
PostgreSQL schema is current at 1.
```

| Check | Result |
| --- | --- |
| Health | `{"status":"ok","version":"0.9.0","schema":1}` |
| The phase 1 browser cookie | Still signed in as owner: the session came across in the import |
| Projects, revisions, reviews | As in phase 1; both reviews at `"v1"` with their comment (plus a sample revision, finding 1) |
| Images and thumbnails | 112 fetches from the bucket, 0 wrong; nothing on the volume |
| Push `smoke-2`, interrupted | 3 files listed, 2 missing (desktop shot deduplicated); half the new shot sent (2,078 of 4,156 bytes) |
| Restart, then the rest | Upload still `open`; the chunk at offset 2,078 completed the file; manifest sent; sealed |
| Bucket objects | 49 → 52: the new shot, its thumbnail and the manifest |
| Review update (session) | `"v1"` → `"v2"`; the same write with `If-Match: "v1"` (push token) → 409 `review_changed`; the agent reads `"v2"` |
| Push token rotation | The old token → 401; the new one pushes `smoke-3` (1 of 3 missing) |
| Remove project `smoke` | 204; projects `["sample"]`; bucket 53 → 44 objects (the 9 only `smoke` named); PostgreSQL `blobs` 44 rows |
| Restart, the same cookie | Still signed in as owner |
| Session-start limit | 10 × 201, then 429; one Valkey key, `beetle-design:cd2097582b17:rate:session-start:127.0.0.1`, a counter of 12 expiring in under 60 s |
| Restart inside that minute | Still 429 from the first attempt: the limit lives in Valkey, not the process |

Startup with all three set and one of them wrong stopped with one line, never a password:

| Change | Exit | Line |
| --- | --- | --- |
| Wrong Valkey password | 1 | `Redis (BEETLE_DESIGN_REDIS_URL): redis://127.0.0.1:16379/0 cannot be reached, WRONGPASS after 1 attempt` |
| Wrong PostgreSQL password | 1 | `… cannot be reached, SQLSTATE 28P01 (invalid password) after 1 attempt` |
| Wrong S3 secret key | 1 | `S3 storage (BEETLE_DESIGN_S3_BUCKET): bucket "beetle-design" at http://127.0.0.1:19000 cannot be reached, Unknown (HTTP 403) after 1 attempt` |
| `BEETLE_DESIGN_S3_REGION` empty | 2 | `BEETLE_DESIGN_S3_REGION is required when BEETLE_DESIGN_S3_BUCKET is set` |

## 4. Rollback

Backend stopped; the three settings unset; the volume's `blobs/` put back (the S3 phase had
written nothing to it). Started on defaults: `Database is current at schema 10`, blobs on the
volume, state in process memory.

| Check | Result |
| --- | --- |
| Projects, revisions, reviews | Phase 1's snapshot exactly: `smoke` back with `smoke-1`, both reviews at `"v1"` (plus a sample revision, finding 1) |
| Images and thumbnails | 112 fetches from the volume, 0 wrong |
| The phase 1 cookie | Still signed in as owner |
| The token rotated in phase 3 | 401: rotation, `smoke-2`, `smoke-3`, review v2 and the removal live only in PostgreSQL, as [database](../system/database.md) says |

## 5. Each provider alone

The same three containers, each integration suite on its own, as CI's jobs run them:

| Suite | Tests |
| --- | --- |
| `backend/test/s3-integration.test.ts` | 9 passed |
| `backend/test/redis-integration.test.ts` (Valkey database 1) | 11 passed, including a sign-in through the routes |
| `backend/test/postgres-integration.test.ts` | 19 passed |

The same suites passed in `ci/s3`, `ci/redis` and `ci/postgres` at `3097aac`.

## Not proven here

- **OIDC sign-in against all three.** Network access needs an HTTPS origin and an HTTPS issuer;
  this run used local access, so no pending sign-in was stored in Valkey by a real provider.
  The routes' sign-in with Redis is covered by `redis-integration.test.ts` (above) against the
  same Valkey; the OIDC owner in PostgreSQL by the store contract (one owner) in
  `postgres-integration.test.ts`.
- **Containers.** The backend ran from `dist/`, not the image; the tools are the same bundles
  the image carries as `/app/copy-blobs.js` and `/app/import-sqlite.js`.
- **More than one backend instance**, which these adapters do not support.

## Findings

1. **A push to project `sample` brings the shipped sample back.** Startup installs the sample
   whenever the project's latest revision is not the shipped manifest
   (`application/install-sample.ts`), so the first start after `sample-2` added a new
   `sample-1` revision, on PostgreSQL (phase 3) and again on SQLite (phase 4). Its blobs were
   deduplicated. Not caused by the services; recorded in the [backlog](../plans/backlog.md).
2. **Order of the two tools.** Copying blobs with only the S3 settings, then importing with
   only the PostgreSQL ones, worked as above. `copy-blobs.js` reads the database the settings
   select, so with the PostgreSQL URL already set it must run after the import; before it, it
   refuses the unmigrated schema and copies nothing (read from `bootstrap/database.ts`, not run).
   [Database](../system/database.md) now says so.
