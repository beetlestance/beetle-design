# Installation lifecycle

Status: proposed, 18 December 2026. Backlog row "Installation lifecycle". On approval, record
the policy below as a decision and move shipped behaviour to [database](../../system/database.md)
and [storage](../../system/storage.md).

## Outcome

An owner can back up a default installation with one command, restore it onto an empty
volume, and get back to the previous release after an upgrade, and a test proves each step.
The tool backs up only what it owns. Installations on PostgreSQL or a bucket are backed up by
their operators with their own tools, as [storage](../../system/storage.md) says. Self-hosted
products commonly work this way: GitLab asks for a backup before upgrading and goes back only by
restoring one; Grafana migrates at startup and points to a backup for going back.

## Where things stand

| Fact | Where |
| --- | --- |
| Startup migrates forward before listening; each missing step runs in its own transaction (`BEGIN IMMEDIATE`, with `PRAGMA user_version` set inside it) | `backend/src/adapters/sqlite/database.ts` `migrate`, called by `bootstrap/prepare.ts` |
| PostgreSQL does the same: each step in `BEGIN`/`COMMIT` with its row in `beetle_design_migrations`, under a session advisory lock | `backend/src/adapters/postgres/database.ts` `applySteps`, `migrate` |
| A newer schema stops startup with `schema_newer` on both stores | same files; tests `server.test.ts`, `sample.test.ts`, `postgres-integration.test.ts` |
| No test makes a step fail and checks the schema left behind | `backend/test/` |
| Upgrade docs say "download both files and run the last two commands again", with no backup step | `site/src/content/docs/start/install.md` |
| Manual SQLite backup exists only for the owner reset (`VACUUM INTO` in a one-off container) | `site/src/content/docs/guides/oidc-operations.md` |
| The installation guide still says the upgrade migrates to schema 9; the schema is 10 | `site/src/content/docs/guides/installation.md` |

So a failed step leaves the schema of the step before it intact, but an upgrade that applies
several steps and fails part way leaves a schema in between, which the previous release then
refuses as `schema_newer`. That breaks "a failed upgrade leaves the old schema".

## Backup

Contents, for an installation with neither `BEETLE_DESIGN_POSTGRES_URL` nor
`BEETLE_DESIGN_S3_BUCKET` set:

- `backend/design.sqlite`, as a consistent snapshot (below).
- Every blob the snapshot names, from `blobs/sha256/ab/cd/<hash>`, checked against its hash.
- The sample marker `backend/sample-installed`, so a restore does not reinstall a removed sample.
- `manifest.json`: format version, release version, schema, time (UTC), counts and bytes, and
  the SHA-256 of the database snapshot.

Left out: `staging/`. Open uploads resume from what is staged or expire after 24 hours, so a
restore without staging only makes a client resend. Redis and process memory hold only
[transient state](../../system/transient-state.md). The `.env` stays with the operator: it
holds the OIDC client secret, and the backup must not.

**Snapshot: `VACUUM INTO`.** It reads in one transaction, so the copy is consistent while the
backend keeps writing (WAL), and it is one statement the guides already use. The `node:sqlite`
backup API copies pages in steps and starts over when another connection writes, so under
steady pushes it may not finish. `VACUUM INTO` needs the database's size free on the volume
for the temporary file (`/tmp` is 16 MiB), deleted afterwards.

**Order: database first, then blobs.** Blobs are written once by rename before any record names
them, and never rewritten, so every blob the snapshot names already exists, and blobs added
afterwards are only orphans in the archive's eyes and are skipped. A removal between the two
steps (a project or a refused upload) can still delete a blob the snapshot names. So the tool
copies exactly the blobs the snapshot names, checks each SHA-256, and fails (exit 1, "a removal
ran during the backup; run it again or stop the backend") if any is missing. A cold backup
(backend stopped) never meets that; the docs recommend it, and an online run is safe or fails.

The archive holds token and session hashes, the owner's and Viewers' emails and every review:
the docs say to keep it as private as the volume.

## Restore

Restore reads an archive, checks the manifest and every hash, and writes the database file and
blobs to an empty volume. It refuses a volume that already holds `backend/design.sqlite` or any
blob, and an archive whose schema is newer than the image running it (`schema_newer`: use that
release's image). An older schema is fine: the next start migrates it forward. Sessions, the
push token and the owner come back, so nobody needs a new token. To restore over a damaged
installation, the operator starts with a fresh volume (`docker compose down`, then remove or
rename the volume, or use another `BEETLE_DESIGN_INSTANCE`).

## Upgrade and going back

- **Migrate in place, all missing steps in one transaction.** Change both `migrate` functions to
  open one transaction, apply every missing step and record the version, then commit. A failure
  at any step leaves the schema the previous release knows. Both stores run DDL inside
  transactions; the rule to keep is that no step may use a statement that cannot (SQLite
  `PRAGMA foreign_keys` or `journal_mode`, `VACUUM`; PostgreSQL `CREATE INDEX CONCURRENTLY`).
- **Newer schema stays refused,** as today, with a line that names both versions.
- **Back up first.** The install guide's upgrade step and each release's changelog say: back up
  (the command below, or the operator's own for PostgreSQL and the bucket), then upgrade.
- **Going back** after a successful migration means restoring that backup and starting the
  previous release's images, pinned by digest in that release's `beetle-design.env`
  ([release](../../system/release.md)). Anything written after the upgrade is lost; the docs say so.

## External stores

When `BEETLE_DESIGN_POSTGRES_URL` or `BEETLE_DESIGN_S3_BUCKET` is set, backup refuses (exit 2)
and names the setting: it cannot snapshot someone else's database or bucket, and an archive of
the volume alone would name records or objects it does not hold. The docs keep today's advice:
`pg_dump --schema=<schema>` and the bucket's objects under the prefix, with the backend stopped
or together with the volume. Redis needs no backup and is ignored. An installation that wants
the built-in backup can move back to the volume first; there is no tool for that yet
([database](../../system/database.md), [storage](../../system/storage.md)). Upgrades on
PostgreSQL migrate in place in one transaction like SQLite, and going back is the operator's
restore plus the previous images.

## Tooling

Recommended: two entries in the backend image, as `import-sqlite.js` and `copy-blobs.js` are,
run in a one-off container that streams the archive (an uncompressed tar; images do not
compress) through standard output and input, so no host folder needs the container's owner:

```sh
docker compose stop web backend
docker compose run --rm --no-deps -T backend node /app/backup.js > design-2026-12-18.tar
docker compose run --rm --no-deps -T backend node /app/restore.js < design-2026-12-18.tar
```

Exit 0 done, 1 failed and nothing kept (run it again), 2 refused (setting, schema or volume).
The tar is written by a small in-repo writer (regular files only; paths are under 100
characters), so no dependency is added. Rejected: docs only (hand-written `VACUUM INTO` and a
volume `tar`), because it cannot check that every named blob is present, cannot be tested
as shipped, and needs the backend stopped to be right.

## Tests and evidence

- **Migration:** a step that fails after earlier missing steps leaves the starting version and
  tables on SQLite and PostgreSQL (`postgres-integration.test.ts`); a newer schema stays refused.
- **Round trip:** populate an installation (a project with two revisions, a review with
  comments and a decision, the push token, an owner, a removed sample), back up, then
  (a) restore onto an empty folder, (b) upgrade by applying a later test step and go back by
  restoring, (c) delete the database and some blobs and restore. Each checks the review's
  version and body, every blob's hash, that the old push token still pushes, and that the
  sample is not reinstalled.
- **Refusals:** external settings, a non-empty volume, a newer archive, a changed byte in the
  archive, and a removal during an online backup.
- **Evidence run:** with the released images, install release N−1, push the synthetic bundle,
  back up, upgrade to N, restore onto a new volume, go back to N−1 from the backup, and record
  `/api/v1/health` and the checks in `docs/evidence/`.

## Order

1. Migrations in one transaction on both stores, with the failing-step tests.
2. Upgrade docs: back up first, going back, and the schema 9 fix in the installation guide.
3. `backup.js` and `restore.js` with their refusals and the round-trip test.
4. The decision record, system docs and the evidence run with a release.

## Open questions

- Should restore offer a `--replace` that renames the current database and blobs aside on the
  same volume, rather than requiring an empty volume?
- Should the backup be allowed online at all, or refuse unless the backend is stopped (which a
  one-off container cannot see directly)?
- Should backup read the bucket (copying the objects the snapshot names) for operators who want
  one archive, or stay strictly to what the tool owns?
- Does a release ever need a step that cannot run in a transaction, and if so, how is it shipped?
