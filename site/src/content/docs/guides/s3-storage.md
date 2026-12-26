---
title: Store files in S3-compatible storage
description: Keep bundle files and thumbnails in an S3 bucket, and move an existing installation there.
sidebar:
  order: 21
---

By default Design keeps every bundle file, design file and thumbnail on its data volume. It can keep
them in an S3 bucket or an S3-compatible service such as MinIO instead. The database and
partly sent uploads stay on the data volume either way, so keep backing the volume up.

## Set it up

1. Create a bucket. Add a lifecycle rule that aborts incomplete multipart uploads after a day.
2. Give Design an identity that may list the bucket (`s3:ListBucket`) and get, put and
   delete objects, and abort multipart uploads, under its prefix. Listing lets the daily
   cleanup find files that nothing uses; without it the backend starts, but the cleanup logs
   an error.
3. Add the settings to `.env`:

   ```text
   BEETLE_DESIGN_S3_BUCKET=design-blobs
   BEETLE_DESIGN_S3_REGION=eu-west-1
   BEETLE_DESIGN_S3_PREFIX=beetle-design/main
   AWS_ACCESS_KEY_ID=…
   AWS_SECRET_ACCESS_KEY=…
   ```

   For a service other than AWS, also set `BEETLE_DESIGN_S3_ENDPOINT` to its `https://`
   address and, for MinIO and most self-hosted services, `BEETLE_DESIGN_S3_FORCE_PATH_STYLE=true`.
   Instead of keys, Design can use any credential the AWS SDK finds, such as an instance
   role or workload identity.

4. Run `docker compose up -d`. The backend log says
   `Blobs are stored in S3-compatible storage: bucket "design-blobs" at …`.

A new installation needs nothing more. An existing one must copy its files first.

## Move an existing installation

Copy before the backend starts with the bucket, or it cannot find the files pushed before.

1. Stop Design and back up the data volume: `docker compose stop web backend`.
2. Add the settings above to `.env`.
3. Copy and check every file the database names:

   ```text
   docker compose run --rm --no-deps backend node /app/copy-blobs.js
   ```

   The copy uploads each file the bucket does not have yet, then reads every file back
   and checks its size and SHA-256. It ends with the number copied, already there, missing
   and failed. If it was interrupted or something failed, fix what it printed and run it
   again: it skips what is already there.

4. When it says every blob is in the bucket and verified, run `docker compose up -d`.

Open a few projects to check them. The data volume's `blobs` folder is no longer used;
delete it once you are satisfied. There is no tool to move back from a bucket to the volume
yet, so keep the bucket.

## When it does not start

The backend stops with one line naming the problem:

- a setting that is missing or malformed, such as `BEETLE_DESIGN_S3_REGION is required when
  BEETLE_DESIGN_S3_BUCKET is set`;
- a bucket it cannot reach, with the bucket, the endpoint and the error code, such as
  `NotFound (HTTP 404)` for a bucket that does not exist or `Unknown (HTTP 403)` for wrong keys or missing
  permissions.

It never prints keys. If the bucket stops answering later, pushes fail with an error and
nothing is half-published: push again once it answers.
