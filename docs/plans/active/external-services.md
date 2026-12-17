# Environment-configured external services

Status: active, approved 18 December 2026 (all three services). Order: data ports made
asynchronous with SQLite behind them, then S3-compatible storage, then Redis, then PostgreSQL.
Built so far: asynchronous ports, S3-compatible storage ([storage](../../system/storage.md)),
Redis for pending sign-ins and rate limits ([transient state](../../system/transient-state.md)),
and PostgreSQL for durable metadata with an offline SQLite import ([database](../../system/database.md)).

## Outcome

An operator can use an existing PostgreSQL database, S3-compatible object store, or
Redis instance by configuring the backend's environment. Each service is optional
and independently selectable. The default installation uses SQLite, the data volume
for blobs, and process-local transient state.

## Proposed environment

| Setting | Selects | Responsibility |
| --- | --- | --- |
| `BEETLE_DESIGN_POSTGRES_URL` | PostgreSQL when set | Durable metadata and state, including projects, revisions, uploads, reviews, push token hashes, browser sessions, and the OIDC owner binding. |
| `BEETLE_DESIGN_S3_BUCKET` | S3-compatible storage when set | Committed content-addressed bundle files and thumbnails. Local staging keeps resumable offsets until publish. |
| `BEETLE_DESIGN_S3_REGION`, `BEETLE_DESIGN_S3_ENDPOINT`, `BEETLE_DESIGN_S3_PREFIX`, `BEETLE_DESIGN_S3_FORCE_PATH_STYLE` | Object storage connection options | Region, optional custom HTTPS endpoint, isolated key namespace, and path-style addressing for providers that require it. Use the AWS SDK credential chain, including environment credentials and workload identity. |
| `BEETLE_DESIGN_REDIS_URL`, `BEETLE_DESIGN_REDIS_PREFIX` | Redis when the URL is set | Expiring OIDC login transactions and shared request rate limits. Durable review and authorization state stays in the database. |

The names are proposed. Compose and direct container deployments should both pass
the documented settings through to setup and the backend as needed. Explicit but
invalid or unreachable configuration fails with the service name and a diagnostic
that omits credentials. Allow authenticated TLS connections to managed services.
Use a dedicated database or schema, object prefix and Redis key namespace per
installation.

## Implementation

- **PostgreSQL.** Introduce asynchronous persistence where the current SQLite ports
  assume synchronous access. Keep migrations versioned and preserve atomic review
  updates, revision publication and push token replacement. Provide an offline
  SQLite import with validation, a backup and a rollback path before using it on
  an existing installation. A fresh PostgreSQL database is an explicit setup choice.
- **S3.** Keep the SHA-256 addressing and existing authenticated blob API. Upload
  verified objects before publishing metadata that refers to them. Handle
  duplicate writes, retries, partial failures, and orphan cleanup. Switching an
  existing installation requires copying and verifying its referenced blobs.
- **Redis.** Keep login transactions short-lived, browser-bound and single-use,
  and consume them atomically. Keep the existing per-client rate-limit semantics.
  If configured Redis becomes unavailable, return a recoverable error for
  affected operations. The database continues to own existing browser sessions.
- **Operations.** Document which data still lives on disk, how to back it up, and how
  to switch providers safely. Keep OIDC sign-in, browser token management and the
  upload and review APIs consistent across provider choices.

## Acceptance

- The default installation and upgrades continue to work without external services.
- Validate each provider independently and all three together with disposable fixtures.
  Verify startup diagnostics for invalid credentials, unreachable endpoints, and
  incomplete configuration.
- Exercise push, resume, deduplication, thumbnails, authenticated reads, project
  removal, review updates, token rotation, and OIDC sign-in against the applicable
  providers. Test retries and concurrent writes where the store semantics change.
- Migrate an existing installation fixture, verify review versions and referenced
  blobs, and exercise rollback before documenting production cutover.

The first release of these adapters targets one backend instance per installation.
Running multiple backend replicas would also need shared upload staging, job recovery,
and cross-instance coordination for publication and cleanup.
