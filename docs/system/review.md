# Review state as built

Status: current. Part of [what is built](README.md). Plan: [review file](../plans/active/review-file.md);
decisions [014](../decisions/014-review-state-in-the-installation.md) and
[016](../decisions/016-one-review-per-project.md).

## Storage

One review per project, in `reviews` (project, version, JSON body, updated at). It is read
and written as `review.json` through any revision of the project. Version 0 means nobody has
written it yet: `GET` answers `{ version: 1, product, cases: {} }`. Code:
`domain/review.ts`, `domain/review-merge.ts`, `application/review.ts`,
`adapters/http/review-routes.ts`, `adapters/sqlite/review-store.ts`.

## Operations

`GET` and `PUT /api/v1/projects/{p}/revisions/{r}/review.json`; `r` is a revision id or
`latest`. A request with an `Authorization` header must carry the push token and acts as an
agent (`token:push`). Any other request needs a browser session and acts as the reviewer
(`admin`); its `PUT` also needs CSRF and the exact `Origin` ([security](security.md)).

- `ETag` is `"v<version>"`. `PUT` needs `If-Match` with it: missing answers 428
  `precondition_required`, malformed 400 `invalid_request`, any other version 409
  `review_changed`. The version check is in the `UPDATE` statement itself.
- The body must match `contracts/schemas/review-file.schema.json` (400 `invalid_request`
  with up to five schema errors), at most 8 MiB (413 `body_too_large`), and name the
  project's product.
- The answer is the stored review and its new `ETag`. A write that changes nothing keeps
  the version.

## Rules for a write

The written file is compared with the stored one (`mergeReview`). Problems answer 422
`review_refused` naming up to five of them.

- Comments are never deleted or moved to another case, and ids are unique.
- `revision`, `shot`, `sha256`, `pin`, `text`, `at` and `by` never change.
- Status moves: an agent `open` or `reopened` → `fixed`, with a `resolution`; the reviewer
  `fixed` → `resolved` or `reopened`, leaving the resolution as it is. Nothing else.
- Only the reviewer adds comments (status `open`, no resolution) and sets, changes or
  clears a decision. `changes` needs at least one comment in the case.
- At most 50,000 comments in all; at most 4,000 characters each (schema).
- The installation stamps `at` and `by` on new comments and resolutions, and `decidedAt`
  and `decidedBy` on decisions; values sent for unchanged items must match. Cases are
  sorted by id; a case with no comment and no decision is dropped.

## Command line

`beetle-design review pull --to <url> --project <id> [--revision <id>] [--file <path>]`
writes the review to `--file` (default `./review.json`) and its `ETag` to `<file>.etag`.
`review push` checks the file against the schema, sends it with that `If-Match`, and on
success writes back what the installation stored. A conflict or refusal prints
`Refused (<code>):` and a sentence saying what to do, and exits 1.

Known gaps: the Review screen does not show comments or decisions yet; a comment's shot and
revision are not checked against the bundle.
