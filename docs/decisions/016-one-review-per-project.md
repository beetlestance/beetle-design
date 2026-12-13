# Decision 016: one review per project, two credentials on one URL

Status: accepted, 13 December 2026. Implements
[decision 014](014-review-state-in-the-installation.md) and the
[review file plan](../plans/active/review-file.md).

## Decision

- The installation keeps **one review per project**, not one per revision. Each comment
  records the revision, shot and SHA-256 it was made on. `GET` and `PUT
  /api/v1/projects/{p}/revisions/{r}/review.json` read and write that one review through
  any revision of the project; the path keeps the plan's shape.
- The same URL takes **either credential**. A request with `Authorization: Bearer` is an
  agent and must carry the push token; any other request needs a browser session, and its
  writes need CSRF.
- Concurrency is the plan's `If-Match` rule. The `ETag` is `"v<version>"`; a stale version
  answers **409** `review_changed` (not 412), as other conflicts in this API do. A missing
  `If-Match` answers 428.
- The installation enforces the plan's lifecycle per role, and stamps `at`, `by`,
  `decidedAt` and `decidedBy` itself. These fields may be left out when writing.
- `review pull` keeps the `ETag` in `<file>.etag` beside `review.json`, so the file stays
  exactly the schema.

## Why

The loop crosses revisions: a reviewer comments on revision A, the agent pushes revision B
with the fix and names it in `resolution.revision`, and the viewer compares each comment's
SHA-256 with the bundle it shows. A review per revision would start empty on B and lose
the comments the agent just fixed, or need copying between revisions with forks to merge.

One URL keeps the plan's single exchange point for agents and the viewer. A browser cannot
send `Authorization` to another origin without CORS, which the installation never allows,
so the token branch adds no cross-site risk.

Stamping actors on the server means a client cannot claim to be someone else.

## Alternatives

- A review per revision, copied forward on each push: rejected for the forks above.
- Separate URLs for agents and browsers: rejected; two names for one resource.
- The `ETag` inside `review.json`: rejected; agents are told to change nothing but status
  and resolution, and the plan's schema has no such field.

## Consequences

A decision stays on a case across revisions; the Review screen should show when the shot
changed after `decidedAt`. Several projects never share a review.

## Review triggers

Revisit when decisions must reset per revision, or when D5's finer-grained API arrives.
