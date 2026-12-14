---
title: Resolve review comments with an agent
description: Pull review.json, let an agent fix every open comment in one pass, and push the answers back.
sidebar:
  order: 7
---

Every comment a reviewer makes is a task an agent can read and resolve in one pass. The
reviewer then checks only what the agent says it fixed.

## 1. Pull the review

In the repository the agent works in:

```sh
export BEETLE_DESIGN_TOKEN=<token>
node dist/cli/beetle-design.js review pull --to http://127.0.0.1:4570 --project shop-app
```

```text
Wrote review.json. Shop app: 3 cases, 5 comments (3 open, 1 reopened, 1 fixed, 0 resolved); 4 comments to fix.
```

This writes `review.json` and `review.json.etag`. Keep both; the second records which
version of the review you pulled.

## 2. Give the agent these instructions

> Read `review.json`. Take every comment with `status` `open` or `reopened`. Each one names
> the `revision` id, `shot` and `sha256` the reviewer saw, an optional `pin` in screenshot
> pixels, and the `text`. Fix it. Then set `status` to `fixed` and add
> `"resolution": { "revision": "<the label of the push with the fix>", "note": "<one line>" }`.
> Change nothing else: do not add, delete or reword comments, and do not touch decisions.

A comment's `revision` is the installation's id for the revision the reviewer saw (32 hex
characters). For the resolution's `revision`, write the label of the push that has the fix,
for example the Git commit of the suite, or its revision id. The installation stores the id
of the newest revision of the project with that label, so `review pull` then shows an id.
A label no revision has is refused, so push the screenshots first. Each decision's
`decidedOn` records the revision and screenshots it was made on; the installation sets it,
so leave it alone.

## 3. Push the new screenshots, then the review

Push the bundle with the fixes first, so the reviewer sees the new screenshots and the
installation knows the label your resolutions name:

```sh
node dist/cli/beetle-design.js push beetle-lab ../web/visual --to http://127.0.0.1:4570
node dist/cli/beetle-design.js review push --to http://127.0.0.1:4570 --project shop-app
```

The installation records `token:push` and the time on every resolution. The Review screen
compares each fixed comment's screenshot with the same shot in the revision you named, and
says when it is still the one the reviewer commented on. The reviewer then resolves each
fixed comment or reopens it.

## When the push is refused

| Message | Do |
| --- | --- |
| `Refused (review_changed)` | The reviewer changed the review after your pull. Pull again (this replaces your file), redo the changes and push. |
| `Refused (review_refused)` | The file changes something an agent may not, or a resolution names a revision the project does not have. The message names the comments; undo those changes, or push that revision first and push the review again. |
| `breaks the schema` | The file is not a valid review. Nothing was sent. |
| `.etag is missing` | Pull first; the push needs the version you pulled. |
