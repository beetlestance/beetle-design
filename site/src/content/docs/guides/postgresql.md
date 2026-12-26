---
title: Keep metadata in PostgreSQL
description: Store projects, reviews, sessions and the rest of Design's records in an existing PostgreSQL database instead of SQLite.
sidebar:
  order: 22
---

Design keeps its records (projects, revisions and designs, uploads, reviews, sessions, access
token hashes, organisations, members and roles, and the audit list) in a SQLite file on its data volume. It can keep them in a
PostgreSQL database you already run instead. Screenshots and thumbnails stay on the data volume,
or in your bucket if you [use one](/guides/s3-storage/), so the volume is still needed.

## Set it up

1. Create a database, or a schema in one, for this installation, and a user that may create
   tables in it.
2. Add the setting to `.env`:

   ```text
   BEETLE_DESIGN_POSTGRES_URL=postgres://design:password@db.example.com:5432/design?sslmode=verify-full
   ```

   Percent-encode special characters in the password. With `sslmode=require`, `verify-ca` or
   `verify-full`, Design connects with TLS and checks the server's certificate and name; use it
   for anything beyond a private network. If the certificate comes from your own CA, mount the
   CA file into the backend container and point `NODE_EXTRA_CA_CERTS` at it. Without `sslmode`
   the connection is not encrypted.

3. Optionally set `BEETLE_DESIGN_POSTGRES_SCHEMA`, such as `design_main`, to keep this
   installation's tables apart from others in the same database. The default is `public`.
4. If this installation already has projects, move them first (below). Otherwise run
   `docker compose up -d`. The backend log says
   `Metadata is stored in PostgreSQL: postgres (TLS) db.example.com:5432/design, schema "design_main".`
   and, the first time, that the schema was migrated (a new installation).

## Move an existing installation

Start the new release once as it is, so its SQLite file is current. Then stop it, keep a copy of
the file, and run the import tool that comes in the image:

```text
docker compose stop web backend
docker compose run --rm --no-deps backend node -e "require('node:fs').copyFileSync('/data/backend/design.sqlite', '/data/backend/design.sqlite.bak')"
docker compose run --rm --no-deps backend node /app/import-sqlite.js
docker compose up -d
```

The tool reads the SQLite file without changing it, copies everything into the empty schema in
one go, checks that every table has the same number of rows and every review the same version,
and only then keeps the result. It refuses a schema that already has data, and if anything goes
wrong it writes nothing. Everyone stays signed in, and your access tokens keep working.

## Go back

Stop Design, remove `BEETLE_DESIGN_POSTGRES_URL` from `.env` and start it again. It reads the
SQLite file it left untouched. Anything pushed or reviewed after the move exists only in
PostgreSQL. Keep the SQLite file until you are sure you will not need it.

## Back it up

Back up the data volume and the PostgreSQL schema (`pg_dump --schema=design_main`) together,
with Design stopped, so the database never names a screenshot the volume's copy does not have.

## When it does not start

The backend stops with one line naming the problem:

- a setting that is malformed, such as
  `BEETLE_DESIGN_POSTGRES_URL must be a postgres:// or postgresql:// URL`;
- a database it cannot reach, with the host and an error code, such as `ECONNREFUSED` when
  nothing listens there, `SQLSTATE 28P01 (invalid password)` for a wrong user or password,
  `SQLSTATE 3D000 (database does not exist)`, `TLS_NOT_SUPPORTED` for `sslmode` against a
  server without TLS, or `SELF_SIGNED_CERT_IN_CHAIN` for a certificate Design does not trust;
- a schema from a newer release of Design (`schema_newer`).

It never prints the password.

## When PostgreSQL stops answering

Design does not fall back to SQLite. Until the database answers again, pages and pushes that need
it fail with an error, which the backend logs. It reconnects by itself.
