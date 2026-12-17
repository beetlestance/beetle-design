# Decision 026: External services are optional and chosen by environment

Status: accepted, 18 December 2026. Built as described in [database](../system/database.md),
[storage](../system/storage.md) and [transient state](../system/transient-state.md)
([retired plan](https://github.com/beetlestance/beetle-design/blob/3097aac/docs/plans/active/external-services.md),
[evidence](../evidence/2026-12-18-external-services-together.md)).

## Context

An installation kept everything on one data volume: SQLite for metadata, content-addressed
blobs, and sign-in transactions and rate limits in process memory. Operators who already run
PostgreSQL, an S3-compatible object store or Redis wanted to use them for backups, capacity
and managed operations, without changing how the default installation works.

## Decision

- **Each service is optional and independent.** Setting `BEETLE_DESIGN_POSTGRES_URL`,
  `BEETLE_DESIGN_S3_BUCKET` or `BEETLE_DESIGN_REDIS_URL` selects that service; any
  combination works. With none, the installation is SQLite, the data volume and process
  memory, as before.
- **Ports first.** The data ports became asynchronous with SQLite behind them; each service
  is another adapter behind the same port and contract tests.
- **Durable state in the database, only transient state in Redis.** Redis holds pending
  sign-ins and rate limits; sessions, the owner and reviews stay in the database. Losing
  Redis restarts a sign-in under way, never signs anyone out.
- **No fallback.** An unreachable configured service answers errors (503 for transient state,
  500 for the database); nothing silently writes elsewhere. Startup refuses invalid or
  unreachable settings with one line that never repeats a credential.
- **Offline moves with a way back.** `copy-blobs` and `import-sqlite` run with the backend
  stopped, verify what they wrote, and never change the volume's SQLite file or blobs, so
  removing the settings returns to the installation as it was before the move.
- **One backend instance per installation.** Upload staging, job recovery and publication
  locks stay local.

## Consequences

- The data volume is still required with all three services: upload staging, import staging
  and the sample marker live there.
- Data written after a move exists only in the services; there is no tool back from
  PostgreSQL to SQLite or from the bucket to the volume.
- Running several backend replicas needs shared staging, job recovery and cross-instance
  coordination for publication and cleanup; that is open work in the backlog.
