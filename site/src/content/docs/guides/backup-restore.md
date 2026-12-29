---
title: Back up, restore and upgrade
description: Back up an installation to one file, restore it onto an empty volume, and go back to the previous release after an upgrade.
sidebar:
  order: 20
---

The backend image carries two tools: `backup.js` writes the installation to one file, and
`restore.js` puts that file onto an empty data volume. They cover the default installation,
where the database and every screenshot are on the data volume. If you keep metadata in
[PostgreSQL](/guides/postgresql/) or files in [a bucket](/guides/s3-storage/), back those up
with their own tools (below): both tools refuse to run with those settings.

## Back up

Run these in the folder with `docker-compose.yml` and `.env`:

```sh
docker compose stop web backend
docker compose run --rm --no-deps -T backend node /app/backup.js > design-2026-12-18.tar
docker compose up -d
```

The file is an uncompressed tar. It holds:

- `manifest.json`: the release and schema that made it, the time, counts and sizes, and the
  database's SHA-256;
- `backend/design.sqlite`, a consistent copy of the database;
- every screenshot, thumbnail and design file the database names, each checked against its
  SHA-256;
- the sample's markers, so a restore does not bring back a sample you removed.

It leaves out uploads still being sent (a client sends them again), Redis and the `.env`,
which holds your sign-in secret. Other files you put on the volume yourself, such as a
`design.sqlite.bak`, are not included.

The archive holds every review, members' emails, the audit list, and the hashes of access
tokens and browser sessions. Keep it as private as the data volume.

**Old screenshots.** A backup holds the pictures there are when it is taken. Take one before
turning on the clearing of [old screenshots](/guides/installation/#old-screenshots).

**While Design runs.** The backup also works with the backend running: the database copy is
taken in one read, so it stays consistent while pushes and reviews go on. Old screenshots may be
cleared, or a project removed, during the backup: every stored screenshot is first set aside as a
hard link on the data volume, so the backup still has what its database copy names. On a volume
without hard links such a backup stops with "a removal or a clearing of old screenshots ran
during the backup; run it again or stop the backend"; stopping the backend first, as above, never
meets that. The database copy needs as much free space on the data volume as the database file,
for a moment.

## Restore

Restore writes only to an empty data volume, so it can never mix two installations. To
replace the current installation, remove its volume first (this deletes everything on it, so
keep the backup safe):

```sh
docker compose down
docker volume rm beetle-design-main-data
docker compose run --rm --no-deps -T backend node /app/restore.js < design-2026-12-18.tar
docker compose up -d
```

Use your `BEETLE_DESIGN_INSTANCE` in the volume's name. To try a restore beside the current
installation instead, set another `BEETLE_DESIGN_INSTANCE` and `BEETLE_DESIGN_PORT` for these
commands: that is a new volume.

Before writing anything, the restore reads `manifest.json` and refuses an archive from a newer
release, or one made before release 0.95.0 (see [Upgrade](#upgrade)). It then writes every file to a folder of its own, checks every SHA-256, the database
and its counts, and only then moves them into place. Projects, reviews, access tokens, the
owner and members come back; everyone stays signed in and agents keep their token. A backup from
an older release, 0.95.0 or later, is fine: the next start updates the database.

## Upgrade

**From a release before 0.95.0, update to 0.95.0 first.** Start it once, then update again.
A later release refuses an older database (`schema_older`) and changes nothing in it. To do
this, download 0.95.0's files from its
[release page](https://github.com/beetlestance/beetle-design/releases/tag/v0.95.0). A backup made
before 0.95.0 is restored the same way: with 0.95.0, started once, then updated.

1. Back up, as above, with the release you are running. Releases up to 0.10.0 have no
   `backup.js`: copy the data volume with the backend stopped instead.
2. Download the newer release files (`docker-compose.yml`, `renderer-seccomp.json` and `beetle-design.env` as
   `.env`, keeping your own settings), then `docker compose pull` and
   `docker compose up -d --no-build`.

Before it answers, the backend updates the database to the new release's schema, all steps in
one transaction: if any step fails, the database is left exactly as the previous release
knows it, the backend stops with the reason, and the previous release starts on it again.

## Go back to the previous release

After a successful upgrade, the database is at the new schema, and an older release refuses
it (`schema_newer`). Going back means restoring the backup you took before the upgrade and
starting the previous release's images. Anything pushed or reviewed after the upgrade is lost.

1. Restore the backup onto an empty volume, as above, with the release you upgraded to.
2. Download the previous release's `beetle-design.env` from its
   [release page](https://github.com/beetlestance/beetle-design/releases): it names both
   images by digest. Put its two lines in `.env` in place of the current ones.
3. `docker compose pull` and `docker compose up -d --no-build`.

## Exit codes

| Code | Means |
| --- | --- |
| 0 | Done |
| 1 | Failed, and nothing was kept: run it again. For a backup, delete the incomplete file. For a restore, the archive is damaged (a changed byte, a missing screenshot, a cut-off file) or the volume could not be written |
| 2 | Refused before anything was written: PostgreSQL or a bucket is configured, the volume is not empty, there is no database to back up, the schema is newer than this release, or the output or input is a terminal |

## PostgreSQL and buckets

With `BEETLE_DESIGN_POSTGRES_URL` or `BEETLE_DESIGN_S3_BUCKET` set, both tools stop with exit 2
and name the setting. The tool cannot copy a database or bucket it does not own, and an archive
of the volume alone would name records or files it does not hold. Back up instead, with Design
stopped:

- the PostgreSQL schema with `pg_dump --schema=design_main` (your schema; `public` by default);
- the bucket's objects under your prefix, with your provider's tools;
- the data volume, which still holds upload staging and the sample's markers.

Upgrades on PostgreSQL work the same way, all steps in one transaction. Going back means
restoring your own backup of the schema and starting the previous release's images. Redis holds
nothing that needs a backup.
