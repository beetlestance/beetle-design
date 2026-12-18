# Database

Where an installation keeps its durable metadata: SQLite on the data volume by default, or an
existing PostgreSQL database. Code: `backend/src/adapters/sqlite/`, `backend/src/adapters/postgres/`,
`backend/src/bootstrap/database.ts`, `stores.ts`, `postgres-config.ts` and `import-sqlite.ts`.
[Decision 026](../decisions/026-environment-configured-services.md).

## What it holds

Projects, revisions and their file lists, uploads and their file lists, the blob and image
records, reviews (one versioned document per project), the push token's hash, browser sessions
(hashes only), Viewers' allow-list and identities, and the OIDC owner. Both databases hold the
same tables; every port (`backend/src/ports/`) has one adapter for each.

| | Default | With `BEETLE_DESIGN_POSTGRES_URL` |
| --- | --- | --- |
| Metadata | `backend/design.sqlite` on the data volume, schema 10 (`PRAGMA user_version`) | The tables in one schema of the database, schema 1 (`beetle_design_migrations`) |
| Blobs, upload staging, the sample marker | Data volume (blobs: or the bucket, [storage](storage.md)) | The same |

The data volume is still needed with PostgreSQL. Nothing writes `design.sqlite` while the URL
is set; a file left from before is not read.

## Settings

Setting the URL selects PostgreSQL. An empty value is unset, so Compose passes both names
through (`docker-compose.yml`, `.env.example`).

| Setting | Meaning |
| --- | --- |
| `BEETLE_DESIGN_POSTGRES_URL` | `postgres://` or `postgresql://`: optional user and password (percent-encoded), host, optional port (5432), a database name, and at most one query parameter, `sslmode` |
| `BEETLE_DESIGN_POSTGRES_SCHEMA` | Optional schema for this installation's tables: a lowercase identifier, not `pg_*`. Default `public`. Requires the URL |

`sslmode=require`, `verify-ca` and `verify-full` all connect with TLS and check the server's
certificate and host name against Node's CA store, stricter than libpq's `require`; a private CA
goes in `NODE_EXTRA_CA_CERTS` (a file mounted into the backend container). There is no option to
skip the check. Without `sslmode`, or with `disable`, the connection is not encrypted: use that
on a private network only, since the password and every review cross it.

Use one database, or one schema, per installation. The backend creates a missing schema (that
needs `CREATE` on the database); otherwise its user needs `USAGE` and `CREATE` on the schema and
owns the tables it creates. Two installations in one database never share a table or a lock.

## Startup

An invalid setting stops the backend (exit 2) with one line naming it; the message never repeats
the URL. Before it prepares the database, the backend connects and sends `SELECT 1`, waiting at
most 5 seconds. A refusal (SQLSTATE class 28 for a wrong user or password, `3D000` for a missing
database, `42501`, a certificate it does not trust, a server without TLS) fails at once; anything
else is tried twice, two seconds apart. Then it stops (exit 1) with the setting, host, port,
database, schema and an error code (`SQLSTATE 28P01 (invalid password)`, `ECONNREFUSED`,
`TLS_NOT_SUPPORTED`, `SELF_SIGNED_CERT_IN_CHAIN`), never the user, password or a server message.

Then it migrates: all missing steps in one transaction under a session advisory lock, so
two backends starting at once migrate in turn, and a failing step leaves the schema the previous
release knows (SQLite does the same with `BEGIN IMMEDIATE`; [decision 027](../decisions/027-installation-lifecycle.md)). A schema from a newer release stops startup
(`schema_newer`). Step 1 is SQLite's schema 10 in one step. Text columns use the `"C"`
collation, so ordering matches SQLite's whatever the database's locale; times are ISO 8601 text.
The log says where metadata is kept and the schema version.

## Behaviour

- **Atomic writes.** A store method that checks stored state before writing (publishing a
  revision, removing a project or a refused upload, storing a new upload, rotating the push
  token, claiming the owner, the allow-list) is one transaction that first takes the schema's
  transaction advisory lock, so these run one at a time as under SQLite's `BEGIN IMMEDIATE`.
  A review update is one `UPDATE … WHERE version = $n`: of two writes from one version, one wins
  and the other is refused (`review_changed`). Expiry is one `UPDATE … RETURNING`.
- **Checking mark.** A seal marks its upload (`uploads.checking`) in the database before its
  images are checked, only while the upload is still open; expiry refuses only unmarked uploads
  in the same statement. So expiry can never refuse an upload whose check has started, and a
  check cannot start on one that expired. Refusing or publishing clears the mark, as does a
  check that stops on an installation fault. Startup clears marks a restart left behind. Both
  databases do this (SQLite schema 10).
- **Pool.** At most 10 connections, idle ones closed after 30 seconds, `application_name`
  `beetle-design`. While PostgreSQL does not answer, requests that need it fail with 500 and are
  logged; each waits at most 5 seconds for a connection. A lost idle connection is logged with
  its code and replaced on the next query. Nothing falls back to SQLite.
- **Shutdown.** `SIGTERM` closes the HTTP server, Redis, then the pool.

## Moving an installation to PostgreSQL

The image carries an import tool, `/app/import-sqlite.js` (`bootstrap/import-sqlite.ts`,
`adapters/postgres/import-sqlite.ts`). Start this release once on SQLite first, so the file is
at schema 10. Then, with the `BEETLE_DESIGN_POSTGRES_*` settings in `.env`:

```text
docker compose stop web backend
docker compose run --rm --no-deps backend node -e "require('node:fs').copyFileSync('/data/backend/design.sqlite', '/data/backend/design.sqlite.bak')"
docker compose run --rm --no-deps backend node /app/import-sqlite.js
docker compose up -d
```

The tool opens the SQLite file read-only and never changes or deletes it. It migrates the
PostgreSQL schema, refuses one that holds any row, then copies every table in one transaction,
checks that each table's row count, every review's version and every upload's link to its
revision match, and only then commits. It prints each table's count. Exit 0: imported; 1: refused
or failed, and nothing was written (fix the line it printed and run it again); 2: a setting is
missing or the SQLite file is at another schema. Sessions, the push token and the owner come
across, so nobody signs in again and pushes keep their token.

Moving to a bucket as well: `copy-blobs.js` reads the database the settings select, so run it
before setting the PostgreSQL URL or after the import; before the import it refuses the
unmigrated schema. Both orders leave the SQLite file and the volume's blobs as the way back
([evidence](../evidence/2026-12-18-external-services-together.md)).

**Backup.** Keep the SQLite file (and the copy above) until the installation has been checked.
Back up PostgreSQL with its own tools (`pg_dump --schema=<schema>`), with the backend stopped or
together with the data volume, so no record names a blob the volume copy lacks; `backup.js`
refuses this installation (below).

**Rollback.** Stop the backend, remove `BEETLE_DESIGN_POSTGRES_URL` from `.env` and start it: it
reads the unchanged SQLite file again. Anything pushed, reviewed or signed in after the switch
exists only in PostgreSQL and is lost on the way back (blobs it added stay on the volume unused).
To try again, drop the schema (`DROP SCHEMA <schema> CASCADE`) or use a new one. There is no tool
from PostgreSQL back to SQLite.

A fresh installation can start on PostgreSQL directly: the first start creates the tables and
installs the sample, unless the data volume's sample marker says it was removed before. The
sample's one-time move from `sample` to `_sample` ([system](README.md)) runs on either database,
with its marker on the data volume.

## Backup and restore

The image carries `/app/backup.js` and `/app/restore.js` (`bootstrap/backup.ts`, `restore.ts`,
`archive-tool.ts`; `adapters/archive/`) for the default installation only: with
`BEETLE_DESIGN_POSTGRES_URL` or `BEETLE_DESIGN_S3_BUCKET` set both exit 2 naming the setting
([decision 027](../decisions/027-installation-lifecycle.md)). The archive is an uncompressed tar
on standard output or input, written and read by `adapters/archive/tar.ts` (regular files only,
paths under 100 characters; the reader refuses absolute paths, `..`, links, prefixes, bad
checksums and anything past the manifest's counts and bytes). Entries, in order:
`manifest.json` (format 1, release, schema, UTC time, counts of projects, revisions, reviews and
blobs, database and blob bytes, the database's SHA-256), `backend/design.sqlite`, the sample
markers `backend/sample-installed` and `sample-moved` when present, and every blob the snapshot's
`blobs` table names. Not included: `staging/`, Redis, the `.env`, other files on the volume.

- **Backup.** `VACUUM INTO` a file under `staging/` (one read transaction, so it is consistent
  while the backend writes; set to rollback journal), refused (exit 2) without a database or at a
  newer schema. Before writing anything it checks every named blob is on the volume at its size,
  else exit 1 ("a removal ran during the backup"); each blob is hashed as it streams, and a
  mismatch or a vanished blob is exit 1 with the output incomplete. Online is allowed; the guide
  recommends stopping the backend.
- **Restore.** Refuses (exit 2) a volume with any file under `backend/` or `blobs/`, and a
  manifest schema newer than the image's. Writes entries to `staging/restore-<id>/`, checks every
  hash, the database's SHA-256, `PRAGMA quick_check`, schema, counts and that every blob row is
  present, then moves blobs, markers and last the database into place; any failure removes the
  work folder (exit 1). No `--replace`: the operator empties the volume or uses a new one.
- **Upgrades and going back.** Back up, then upgrade. Going back after a migration is restoring
  that backup and starting the previous release's images by digest from its `beetle-design.env`.

## Checks

`backend/test/store-atomicity-contract.ts` holds the guarding checks and concurrent writes (one
review version, one rotation, one owner, expiry against a check). It runs against SQLite
(`store-atomicity.test.ts`) and PostgreSQL (`postgres-integration.test.ts`, which also compares
every store answer with SQLite's (`store-parity.ts`), runs an installation through push, review,
restart and removal, the import and its refusal, and the startup diagnostics). That suite runs
with `BEETLE_DESIGN_TEST_POSTGRES_URL` set, else it is skipped with a message; each test uses its
own schema and drops it. `postgres-config.test.ts` covers settings and error codes without a
server. CI's `ci/postgres` job runs the suite against a digest-pinned PostgreSQL; it is not a
required check.
