---
title: Content-addressed blobs
description: Why files are stored by their SHA-256, and why a second push sends so little.
sidebar:
  order: 3
---

The installation stores every screenshot and design file by its SHA-256 hash. A stored file is called a blob.

- **Written once.** A blob is never changed. Its name is its hash, so the same bytes are
  stored once, however many revisions use them.
- **Only what is missing is sent.** When an upload starts, the client lists every file's
  hash. The installation answers with the hashes it does not have, and the client sends
  only those. An upload where few screens changed sends only those screens; an import sends the whole archive, and only new files are stored.
- **Checked on arrival.** Small files arrive many to a request, larger ones in chunks of up
  to 8 MiB. When a file is complete, its bytes are hashed. If they do not match the hash it was sent under, the file is dropped.
- **Resumable.** A chunk may repeat bytes that already arrived, as long as they match, so a
  client can resend after a lost answer.
- **Decoded once.** An image's size and thumbnail are recorded by its hash, so an image
  shared by later revisions is never decoded again.

Partly sent files wait in a staging folder. An upload left open for 24 hours is refused,
and its staging is deleted when the next upload starts, or by the daily cleanup.

Removing a refused upload on Home deletes its partly sent files and the files only it used.
A file that a revision, design or another upload uses is kept.

A daily cleanup deletes stored files that nothing uses once they are older than
`BEETLE_DESIGN_BLOB_RETENTION_DAYS` (7 days by default).
