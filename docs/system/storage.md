# Storage

Where an installation keeps its data, and the optional S3-compatible storage for committed
blobs. Code: `backend/src/adapters/blobs/`, `backend/src/bootstrap/blob-store.ts` and
`s3-config.ts`. [Decision 026](../decisions/026-environment-configured-services.md).

## Where data lives

| Data | Default | With `BEETLE_DESIGN_S3_BUCKET` |
| --- | --- | --- |
| Database (`backend/design.sqlite`, or PostgreSQL: [database](database.md)), sample marker | Data volume | Data volume |
| Upload staging (`staging/<upload>/<hash>.part`), import staging | Data volume | Data volume |
| Committed bundle files and thumbnails | `blobs/sha256/ab/cd/<hash>` on the data volume | `<prefix>/blobs/<hash>` in the bucket |

A backup needs the data volume in both cases, the bucket's objects under the prefix when
it is set, and the PostgreSQL schema when `BEETLE_DESIGN_POSTGRES_URL` is set. Redis, when configured, holds only [transient state](transient-state.md) and needs none. Back both up with the backend stopped, or the database may name a blob that the
copy of the bucket does not have yet.

## Settings

Setting the bucket selects S3-compatible storage. An empty value is unset, so Compose passes
every name through (`docker-compose.yml`, `.env.example`).

| Setting | Meaning |
| --- | --- |
| `BEETLE_DESIGN_S3_BUCKET` | The bucket: 3 to 63 lowercase letters, digits, `.` and `-`. Required when any other `BEETLE_DESIGN_S3_*` setting is set |
| `BEETLE_DESIGN_S3_REGION` | Required with the bucket. `us-east-1` suits most S3-compatible providers |
| `BEETLE_DESIGN_S3_ENDPOINT` | Optional custom endpoint, an `https://` origin with no credentials, path or query. `http://` is accepted for a trusted private network only: blob bytes then cross it unencrypted |
| `BEETLE_DESIGN_S3_PREFIX` | Optional key namespace, segments of letters, digits, `.`, `_` and `-` joined by `/`. Use one per installation |
| `BEETLE_DESIGN_S3_FORCE_PATH_STYLE` | `true` for providers that need path-style addressing (MinIO and most self-hosted ones); default `false` |

Credentials come from the AWS SDK's default chain: `AWS_ACCESS_KEY_ID` and
`AWS_SECRET_ACCESS_KEY` (with `AWS_SESSION_TOKEN`), web identity, container or instance
roles. Compose passes the three `AWS_*` keys through; one key of the pair without the other
stops startup. The installation needs `s3:HeadBucket` (`ListBucket`), `GetObject`,
`PutObject`, `DeleteObject` and `AbortMultipartUpload` on the prefix.

## Startup

An invalid or incomplete setting stops the backend (exit 2) with one line naming it. Messages
never repeat an endpoint value or any credential. Before it prepares the database, the backend
sends `HeadBucket`: a refusal (any 4xx, such as `NotFound (HTTP 404)` or `Unknown (HTTP 403)` for wrong keys or permissions; a `HEAD` answer has no error body)
fails at once; anything else is tried twice, two seconds apart, each with the SDK's own three
attempts. Then it stops (exit 1) with the bucket, the endpoint (or AWS and the region) and the
SDK's error code, never its message. The log then says where blobs are stored.

## Behaviour

- **Publish.** When a file is complete, the backend hashes the staged file; a mismatch drops it
  (`hash_mismatch`), as on the data volume. Otherwise it uploads it, then checks the stored
  size, and only then records the blob (`receive-chunk.ts`, under the hash's lock). Files up
  to 16 MiB go as one `PutObject` with `x-amz-checksum-sha256`; larger files as a multipart
  upload of 8 MiB parts, each with its SHA-256. An object already at the key with the same
  size is the same blob, so it is not written again.
- **Failures.** A failed upload answers 500, records nothing and keeps the staged file:
  resending the last chunk publishes it again. A failed multipart upload is aborted; if the
  abort fails too, a bucket lifecycle rule for incomplete multipart uploads (a day or more)
  removes the parts. Thumbnails are stored the same way before their image is recorded.
- **Reads.** `HeadObject` for sizes, a ranged `GetObject` for headers, streamed `GetObject`
  for blob responses. The blob API, its sessions and caching are unchanged.
- **Removal.** A project or refused upload removal deletes the objects nothing names any more,
  as on disk; an object already gone is not an error.
- **Orphans.** An object stored just before a crash, whose record was never written, stays in
  the bucket until the same file is pushed again, which records it. Nothing sweeps the bucket.

## Moving an installation to a bucket

The image carries a copy tool, `/app/copy-blobs.js` (`backend/src/bootstrap/copy-blobs.ts`).
With the `BEETLE_DESIGN_S3_*` settings in `.env` and the backend stopped:

```text
docker compose stop web backend
docker compose run --rm --no-deps backend node /app/copy-blobs.js
docker compose up -d
```

It refuses a database at another schema (start this release once first), reads every blob the
database records, hash order, checks its size and SHA-256 on the volume, uploads it unless the
bucket has it at that size, and reads it back to check size and SHA-256 again. It prints a line
every 200 blobs and a summary of copied, already there, missing on the volume, and failed.
Exit 0 means every blob is in the bucket and verified; 1 means run it again after fixing the
lines it printed (an object of the right size with the wrong bytes must be deleted first).
Running it again is safe and verifies what is already there. Every blob is read back, so it
downloads as much as it uploads.

The volume's `blobs/` folder is not used once the backend starts with the bucket; keep it until
the installation has been checked, then delete it. Moving back from a bucket to the volume has
no tool yet: blobs pushed after the switch exist only in the bucket.

## Checks

`backend/test/blob-store-contract.ts` is what every blob store promises; it runs against the
data volume (`blob-store.test.ts`), an in-memory client double with the error paths
(`s3-blob-store.test.ts`), and a real service (`s3-integration.test.ts`, with
`BEETLE_DESIGN_TEST_S3_ENDPOINT` set, else skipped with a message). CI's `ci/s3` job runs the
last against a digest-pinned MinIO; it is not a required check.
