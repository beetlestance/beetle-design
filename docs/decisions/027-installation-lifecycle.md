# Decision 027: The tool backs up what it owns; upgrades migrate in place in one transaction

Status: accepted, 18 December 2026. Built as described in
[database](../system/database.md#backup-and-restore) and [storage](../system/storage.md)
([retired plan](https://github.com/beetlestance/beetle-design/blob/93d7642/docs/plans/proposed/installation-lifecycle.md)).

## Context

An installation had no backup step in its upgrade docs, and startup applied each missing
migration step in its own transaction, so an upgrade that failed part way left a schema the
previous release refused. Operators of PostgreSQL or a bucket already back those up with their
own tools. Self-hosted products commonly split the work this way: GitLab asks for a backup
before upgrading and goes back only by restoring one; Grafana migrates at startup and points to
a backup for going back.

## Decision

- **The tool backs up only what it owns.** `backup.js` and `restore.js` in the backend image
  archive the default installation: the SQLite database (a `VACUUM INTO` snapshot), the blobs
  it names, each checked against its hash, and the sample markers. With
  `BEETLE_DESIGN_POSTGRES_URL` or `BEETLE_DESIGN_S3_BUCKET` set they refuse (exit 2) and name the
  setting; operators back up external stores themselves. Backup never copies bucket objects.
- **Restore writes only to an empty volume.** No `--replace`: replacing an installation means
  removing its volume or using a new instance first, so two installations are never mixed.
- **Online backup is allowed; stopping the backend is recommended.** The snapshot is
  consistent while the backend writes; a removal that deletes a named blob fails the backup.
- **Upgrades migrate in place, all missing steps in one transaction,** on SQLite and
  PostgreSQL (under its advisory lock). A failure at any step leaves the schema the previous
  release knows. A newer schema stays refused (`schema_newer`).
- **Going back is restore plus the previous images,** pinned by digest in that release's
  `beetle-design.env`. Anything written after the upgrade is lost; the docs say so.
- **Every step must run in a transaction.** No migration step may use a statement that cannot
  (SQLite `VACUUM`, `PRAGMA journal_mode` or `foreign_keys`; PostgreSQL
  `CREATE INDEX CONCURRENTLY`). A release that ever needs one documents it in its changelog and
  upgrade notes; there is no mechanism for it now.

## Consequences

- The archive holds token and session hashes, emails and every review: it is as private as
  the volume.
- `staging/`, Redis and the `.env` are not in the archive; open uploads are sent again.
- Installations on PostgreSQL or a bucket get no built-in backup; moving back to the volume
  has no tool yet.
- Releases up to 0.10.0 have no `backup.js`; their operators copy the volume.
