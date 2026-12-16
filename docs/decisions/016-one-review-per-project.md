# Decision 016: one review per project, two credentials on one URL

Status: accepted, 13 December 2026; amended 14 December 2026 (see the two Amendments). Implements
[decision 014](014-review-state-in-the-installation.md) and the
[review file plan](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/review-file.md).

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

A decision stays on a case across revisions; the Review screen shows which shots changed
since it (see Amendment). Several projects never share a review.

## Amendment: revisions by id, decisions with their shots

`review.json` is now version 2. A comment's `revision` is the installation's revision id
(32 hex), checked to be a revision of the project; the screen looks its label up. A new
comment's `shot` and `sha256` must be the case's shot in that revision. Each decision has
`decidedOn`: the revision id and the case's shots in it (shot id → SHA-256), read by the
installation from that revision's manifest, so a client cannot claim another revision's
hashes. A reviewer may name the revision (the screen sends the one on screen), and naming
another revision records the same decision again. The screen says exactly "The screenshot
changed since you approved" (or "since you requested changes") and which shots.
`resolution.revision` stays free text, as the agent names its push (changed by the second
amendment). Reviews stored as
version 1 are read as version 2: labels map to the revision with that label, decisions to
the revision current when made. This replaces the earlier guess from comment times.

## Amendment: resolutions by id

`resolution.revision` is stored as the installation's revision id, like a comment's
`revision`; the screen looks its label up. An agent still writes the label it pushed, or an
id: the installation stores the id of the newest revision of the project with that label,
and refuses a label no revision has with 422 `review_refused`, asking for that revision to
be pushed first. So the agent pushes the bundle before the review. Why: the screen can now
compare exactly the comment's SHA-256 with the same shot in the revision with the fix, not
with whatever revision is on screen. The file keeps version 2 and its shape; no field is
added. A resolution stored with a label is read as the newest revision with that label
pushed by the resolution's time, else the first pushed after it; a label no revision has
stays as written, and the screen shows it without the check.

## Review triggers

Revisit when decisions must reset per revision, or when D5's finer-grained API arrives.
