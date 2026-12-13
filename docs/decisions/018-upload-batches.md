# Decision 018: Send small files several to a request

Status: accepted, 14 December 2026. Asked for by the maintainer after the 20,000-shot push
took 519 s, most of it one request per file ([evidence](../evidence/2026-12-13-matrix-20000.md)).
Extends the upload protocol of [decision 017](017-browser-zip-upload.md).

## Decision

- **`POST /api/v1/uploads/{id}/batch`** carries several whole files in one
  `application/octet-stream` body of at most 8 MiB, the chunk limit. Big-endian: a u32
  count, then per file its raw SHA-256 (32 bytes), a u32 length and the bytes.
- The installation parses the whole body before writing anything
  (`backend/src/domain/batch.ts`): 1 to 1,000 files; no empty file; the declared lengths
  must use every byte of the body, no more and no less. Each hash must be in the upload's
  file list, once per batch, with the size the list gives. Otherwise 400 `invalid_batch`
  or 404 `blob_not_in_upload`, with a sentence naming the file.
- Each file then takes the chunk path at offset 0 (`application/receive-batch.ts` calls
  `receiveChunk`): the same staging, per-file lock, SHA-256 check (422 `hash_mismatch`),
  blob lock and publish. A file already stored is accepted again, so a retried batch whose
  answer was lost succeeds. Files before a bad one stay stored: they hashed correctly.
- Same credentials as the other upload routes: push token, or session with CSRF and the
  exact `Origin`.
- The start answer advertises `batch: { bytes, files }`. Clients (`push` and **Upload a
  bundle**, shared code in `contracts/src/batch.ts`) pack files of at most 1 MiB, in order,
  into batches within those limits; larger files keep the chunk route. Four requests are in
  flight; each keeps its own three attempts on no answer or a server error.
- The page unpacks each file from the .zip again to send it, as before. It holds at most
  four batches and one large file at a time.
- Storing a file looks up that one file of the upload by hash (`UploadStore.fileOf`), not
  the whole list, on both the chunk and the batch path.
- Progress stays in whole files: a batch's files count as sent when its answer arrives, and
  Home's activity counts files the installation has stored.

## Why

Every request has a fixed cost (headers, auth, routing, a JSON answer) that dwarfs a file
of a few kilobytes. A length-prefixed body is about 30 lines to parse with exact bounds and no
dependency; multipart would need a parser and boundary handling for no gain, since the
client already knows every file's hash and size. Reusing `receiveChunk` keeps one write
path, so batches cannot store anything a chunk could not.

Measuring showed a second cost: every chunk read and sorted the upload's whole file list,
so 20,001 files meant 20,001 reads of 20,001 rows. The one-file lookup alone brought sending
from about 450 s to 36 s; batches with four in flight brought it to 13 s, and the push in
all from 519 s to 65 s ([evidence](../evidence/2026-12-13-matrix-20000.md)).

Four in flight keeps the backend's one CPU busy while a request is on the wire, without
letting one client hold most of the 64 connections.

## Alternatives

- Multipart form bodies: rejected; a parser for a format the client fully controls.
- A tar or .zip body unpacked on the server: rejected for the reasons in decision 017.
- More concurrency only, one file per request: fewer gains, more connections.
- Refusing a file already received: rejected; it would break retries of a lost answer.

## Consequences

An older client still works through chunks. The upload response gains a field, which a
client with a closed schema rejects; nothing has been released yet, so no deployed client
is affected. A refused batch may leave some of its files stored; seal still needs every file.
The backend must store a whole batch within its 30 s idle socket timeout; 1,000 small files
took under 3 s on average in the measurement (20 batches, four at a time, in 13 s).

## Review triggers

Revisit if bundles of files just over 1 MiB become common, or if a reverse proxy in front of
an installation limits bodies below 8 MiB.
