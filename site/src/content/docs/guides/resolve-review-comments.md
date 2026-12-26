---
title: Resolve review comments with an agent
description: Read review.json over HTTP, let an agent fix every open comment in one pass, and send the answers back.
sidebar:
  order: 13
---

Every comment a reviewer makes is a task an agent can read and resolve in one pass. The
reviewer then checks only what the agent says it fixed.

This page is for comments on screenshots. For comments on a live design, an
[agent connected over MCP](/guides/connect-agent/) reads them with `read_review` and marks them
with `mark_fixed` (the command line: `design review` and `design fixed`).

The token needs **Comment and decide**, and its person must be an Admin of the project to mark
comments fixed.

## 1. Read the review

In the repository the agent works in, read the project's `review.json` and keep its `ETag`:

```sh
export BEETLE_DESIGN_TOKEN=<token>
review=http://127.0.0.1:4570/api/v1/projects/shop-app/revisions/latest/review.json
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -D review.headers -o review.json "$review"
sed -n 's/^etag: //Ip' review.headers | tr -d '\r' > review.json.etag
```

The ETag records which version of the review you read; sending changes back needs it.

## 2. Give the agent these instructions

> Read `review.json`. Take every comment with `status` `open` or `reopened`. Each one names
> the `revision` id, `shot` and `sha256` the reviewer saw, an optional `pin` in screenshot
> pixels, and the `text`. Fix it. Then set `status` to `fixed` and add
> `"resolution": { "revision": "<the label of the import with the fix>", "note": "<one line>" }`.
> A comment's `history` says what was done with it: read it first. To ask or explain, append
> `{ "kind": "replied", "text": "<your words>" }` to it. Change nothing else: do not add, delete or
> reword comments or earlier steps, and do not touch decisions, `statuses` or `you`.

A comment's `revision` is the installation's id for the revision the reviewer saw (32 hex
characters). For the resolution's `revision`, write the label of the import that has the fix,
for example the Git commit of the suite, or its revision id. The installation stores the id
of the newest revision of the project with that label, so the next read shows an id.
A label no revision has is refused, so import the screenshots first. Each decision's
`decidedOn` records the revision and screenshots it was made on; the installation sets it,
so leave it alone.

## 3. Import the new screenshots, then send the review

Import the bundle with the fixes first (see [Import a Playwright run](/guides/import-playwright/)),
so the reviewer sees the new screenshots and the installation knows the label your
resolutions name. Then send the file back with the ETag you read:

```sh
curl -fsS -X PUT -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" \
  -H "If-Match: $(cat review.json.etag)" -H 'Content-Type: application/json' \
  --data-binary @review.json "$review"
```

The installation records the token and the time on every resolution. The Review screen
compares each fixed comment's screenshot with the same shot in the revision you named, and
says when it is still the one the reviewer commented on. The reviewer then resolves each
fixed comment or reopens it, saying what is still wrong.

A reply never changes a comment's status and starts no agent. While an agent's reply is the last
thing on a comment, the reviewer sees that it asks and waits for an answer. On a live design, reply
with `reply_comment` (the command line: `design reply <id> --text "…"`), and reopen with what is
still wrong with `reopen_comment` (`design reopen <id> --text "…"`).

## When the review is refused

| Answer | Do |
| --- | --- |
| `409 review_changed` | The reviewer changed the review after you read it. Read it again (this replaces your file), redo the changes and send it. |
| `422 review_refused` | The file changes something an agent may not, or a resolution names a revision the project does not have. The message names the comments; undo those changes, or import that revision first and send the review again. |
| `400 invalid_request` | The file is not a valid review. |
| `428 precondition_required` | Send `If-Match` with the ETag you read. |
