---
title: HTTP API
description: The operations under /api/v1, and the upload protocol that pushes a bundle in batches and chunks.
sidebar:
  order: 2
---

The API is under `/api/v1` on the installation's address. Bodies are JSON. The schemas
are in [`contracts/schemas/`](https://github.com/beetlestance/beetle-design/tree/main/contracts/schemas)
and the operations in
[`contracts/operations.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/operations.json).

## Operations

| Operation                                          | Needs            | Answer                                                |
| -------------------------------------------------- | ---------------- | ----------------------------------------------------- |
| `GET /api/v1/health`                               | Nothing          | 200 `{ status: "ok", version, schema }`               |
| `POST /api/v1/session`                             | Same-origin page | 201 `{ csrf, expiresAt, access }` and the session cookie |
| `GET /api/v1/session`                              | Session          | 200 `{ csrf, expiresAt, access }`                     |
| `DELETE /api/v1/session`                           | Session and CSRF | 204; signs out this browser only                      |
| `GET /api/v1/push-token`                          | Session | 200 `{ configured }` and an ETag |
| `PUT /api/v1/push-token`                          | Session and CSRF; `If-Match` | 200 `{ token }` and a new ETag |
| `GET /api/v1/projects`                             | Session          | 200 `{ projects: [{ id, name, createdAt, latest }] }` |
| `DELETE /api/v1/projects/{p}`                     | Session and CSRF | 204; removes the project and everything stored for it |
| `GET /api/v1/activity`                             | Session          | 200 `{ uploads, total }`: uploads not published yet   |
| `DELETE /api/v1/activity/uploads/{id}`             | Session and CSRF | 204; removes a refused upload                         |
| `GET /api/v1/projects/{p}/revisions/{r}/review.json` | Push token or session | 200 the project's `review.json`, with `ETag` |
| `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Push token, or session and CSRF; `If-Match` | 200 the stored `review.json`, with its new `ETag` |
| `POST /api/v1/uploads`                             | Push token, or session and CSRF | 201 `{ id, missing, chunkSize, batch }`               |
| `PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` | Push token, or session and CSRF | 200 `{ sha256, offset, size, complete }`              |
| `POST /api/v1/uploads/{id}/batch`                  | Push token, or session and CSRF | 200 `{ files, bytes }`                                |
| `POST /api/v1/uploads/{id}/seal`                   | Push token, or session and CSRF | 202 upload status                                     |
| `GET /api/v1/uploads/{id}`                         | Push token or session | 200 upload status                                     |

In the project list, `latest` is the newest revision with its counts, or `null`.
Projects with the most recent activity come first.

The activity lists the newest 50 uploads that are `open`, `checking` or `refused`, with
`files` and `bytes` as `{ received, total }`, the manifest's `product` name and revision
once the seal read it (else `null`), `images` while checking and the `reason` of a refusal.
`total` counts them all. Only a refused upload can be removed: that deletes its partly sent
files and every stored file that no revision or other upload uses. An open upload answers
409 `upload_open` (one nobody finishes expires after 24 hours); one being checked 409
`upload_checking`; a sealed one 409 `upload_closed`; an unknown one 404 `upload_not_found`.

Removing a project deletes its revisions, its review, the uploads that published them and
its refused uploads, then every stored file and thumbnail that no other project or upload
uses. While an upload for the project is open or being checked the answer is
409 `project_busy`; an unknown project answers 404 `project_not_found`. Removing the sample
keeps the record that it was installed, so startup never adds it back.

## Rules for every request

- Uploads need the push token, `Authorization: Bearer <token>` (see [the push token](/guides/push-token/)),
  or a browser session, which Home's **Upload a bundle** uses. A request that sends
  `Authorization` is checked as a token only.
- Browser routes need a session (below). Browser writes also need `X-CSRF-Token` and the
  exact `Origin`; a request whose `Sec-Fetch-Site` is not `same-origin` is refused.
- The `Host` header must be the host of `BEETLE_DESIGN_ORIGIN`. Any other host gets
  403 `host_not_allowed`.
- Every answer has `Cache-Control: no-store`.
- An error answers `{ error, message }`. `error` is a stable code; `message` is a sentence.
  The codes are listed in [Troubleshooting](/reference/troubleshooting/).

## Browser sessions

On a loopback installation, the page starts a session itself: `POST /api/v1/session` with the header
`X-Beetle-Design: session`, the installation's exact address as `Origin`, and
`Sec-Fetch-Site: same-origin`. Each browser gets its own session in the `bd_session`
cookie (`HttpOnly`, `SameSite=Strict`, 8 hours). The installation stores only a hash of it.
`GET /api/v1/session` gives a reloaded page its CSRF token again; it never starts a session.

On a network installation, sign in through `GET /api/v1/auth/oidc/start`. Design creates its
browser session after the provider returns to `/api/v1/auth/oidc/callback`. See
[Open from other machines](/guides/network-access/). At most 10 starts a minute are accepted
from one address.

## Review file

A project has one review: every decision and comment, as
[`review-file.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/review-file.schema.json).
Read and write it through any of the project's revisions; `r` is a revision id or `latest`.

- With `Authorization: Bearer <push token>` you act as an agent (`token:push`). Without it,
  you need a browser session and act as the reviewer (`admin`).
- `ETag` is `"v<n>"`; `"v0"` means nobody has written the review yet. A `PUT` needs
  `If-Match` with the `ETag` you read. If the review changed since, the answer is
  409 `review_changed`; without `If-Match` it is 428 `precondition_required`.
- An agent may only move a comment from `open` or `reopened` to `fixed`, with a
  `resolution` of `revision` (the label or id of a revision already pushed; the installation
  stores the id) and a one-line `note`. The reviewer adds comments, decides,
  and moves `fixed` to `resolved` or `reopened`. Comments are never deleted, and what a
  comment says and points at never changes. Anything else answers 422 `review_refused`.
- The installation fills `at`, `by`, `decidedAt` and `decidedBy`; you may leave them out.
- At most 8 MiB, 50,000 comments and 4,000 characters per comment.

See [Resolve review comments](/guides/resolve-review-comments/) for the agent's loop.

## Push token management

Read `GET /api/v1/push-token` to see whether a token is configured. To issue a new
token, send a bodyless `PUT` with the status response's ETag in `If-Match` and the
session's CSRF header. The response reveals the token once and immediately replaces
any previous token. A missing precondition returns 428. A stale ETag returns 412
`push_token_changed`. Read the current status before retrying. A push token grants
access to the upload and review protocol only.

## Upload protocol

A push has four steps. The `beetle-design` command follows them; any other client can too.

### 1. Start

`POST /api/v1/uploads` with every file of the bundle:

```json
{
  "project": "shop-app",
  "files": [
    { "path": "manifest.json", "size": 2048, "sha256": "…" },
    { "path": "shots/dark/home-desktop.png", "size": 183204, "sha256": "…" }
  ]
}
```

`project` is optional. The list must include `manifest.json`. The body may be at most 9 MiB.
The answer gives the upload `id`, the hashes the installation does not have yet in
`missing`, the `chunkSize` in bytes (8 MiB), and `batch`: `{ bytes, files }`, the most bytes
in one batch body (8 MiB) and the most files in one batch (1,000). Send only the files in
`missing`: small ones in batches, large ones in chunks. The command line and the page put
files up to 1 MiB in batches and keep four requests in flight.

### 2. Send batches and chunks

**Batches.** `POST /api/v1/uploads/{id}/batch` with `Content-Type: application/octet-stream`
and at most `batch.bytes` bytes. The body is big-endian: a 4-byte file count, then for each
file its SHA-256 as 32 raw bytes, its length as 4 bytes, and its bytes. The answer gives the
number of `files` and `bytes` stored.

- The lengths must add up to the whole body, with nothing left over. Each file must be in
  the upload's list, once per batch, with the size the list gives, and not empty. Otherwise
  the answer is 400 `invalid_batch` (or 404 `blob_not_in_upload`) and nothing is stored.
- Each file is checked against its SHA-256 as it is stored. A mismatch answers 422
  `hash_mismatch`; the files before it in the batch stay stored.
- Sending a batch again is safe: files already stored are accepted again.

**Chunks.**

`PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` with `Content-Type: application/octet-stream`
and at most `chunkSize` bytes. `offset` is where the chunk starts in the file.

- The answer's `offset` is how many bytes have arrived. `complete` is true when the whole
  file has arrived and its SHA-256 matched.
- A chunk may start before the end of what has arrived. The overlap must match the bytes
  already received, or the answer is 409 `chunk_conflict`.
- A chunk that starts after the end answers 409 `offset_mismatch`. Send from the offset it names.
- If the finished file does not hash to its SHA-256, the answer is 422 `hash_mismatch` and the
  file is dropped. Send it again from offset 0.

### 3. Seal

`POST /api/v1/uploads/{id}/seal` when every file has arrived. Until then it answers
409 `upload_incomplete`.

The seal checks the manifest and the files at once. A problem answers 422 `bundle_refused`
with a sentence that names the file and the value found. Otherwise it answers
**202** with the state `checking`, and the installation decodes the images in the background.

### 4. Poll

`GET /api/v1/uploads/{id}` until the state is no longer `checking`. The command asks once a second.

| State      | Means                                                                       |
| ---------- | --------------------------------------------------------------------------- |
| `open`     | Files can still be sent. Also after a backend restart during checks: seal again to resume. |
| `checking` | Images are being decoded. `images` gives `checked` and `total`.             |
| `sealed`   | Published. `project` and `revision` with its `summary` of counts.           |
| `refused`  | Refused as a whole. `reason` says why.                                      |

```json
{
  "id": "6f1c…",
  "state": "sealed",
  "project": { "id": "shop-app", "name": "Shop app" },
  "revision": {
    "id": "…",
    "label": "1f2e3d4",
    "createdAt": "2026-12-13T05:00:00Z",
    "summary": {
      "cases": 12, "shots": 30, "skins": 1, "viewports": 2, "boards": 0,
      "scannedShots": 30, "findings": 4, "missingShots": 6
    }
  }
}
```

Pushing the same manifest again, in a new upload, publishes nothing new: the seal returns the
latest revision. Sealing an upload that is not `open` answers 409 `upload_closed`.
