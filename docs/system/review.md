# Review state

One review per project of screenshots (decisions 014, 016; a design's is
[its own](designs.md#comments-and-decisions), and a
design [direction](designs.md#directions)'s are apart from the design's), stored in `reviews` (project, version, JSON,
updated at) and exchanged as `review.json` version 2
(`contracts/schemas/review-file.schema.json`). Code: `domain/review.ts`, `review-merge.ts`,
`review-decision.ts`, `review-status.ts`, `review-anchors.ts`, `review-legacy.ts`, `application/review.ts`,
`adapters/http/review-routes.ts`; screen in `web/src/features/review`.

## Operations

`GET` and `PUT /api/v1/projects/{p}/revisions/{r}/review.json` (`r` an id or `latest`; the
same review through any revision). With `Authorization: Bearer` the token acts as its person
(`token:<id>`, needing **comment and decide** to `PUT`, and also able to mark fixed where the
person may upload); otherwise a session acts as its account (`user:<id>` or `local`; stored
`admin` is the owner), and its `PUT` needs CSRF. Version 0 (never written) reads as
`{ version: 2, product, cases: {} }`; stored version 1 is upgraded on read. Every answer adds
`people` (`{ name, kind }` per actor, never an email), `statuses` (each case's [status](#status))
and `you` (the actor reading); none of the three is stored.

- `ETag` is `"v<version>"`. `PUT` needs `If-Match`: missing 428 `precondition_required`,
  malformed 400, another version 409 `review_changed` (checked in the `UPDATE`).
- A new comment or decision on a version whose [pictures were cleared](services.md#old-screenshots)
  is 409 `pictures_cleared` (checked in the write's transaction). Changes to what is there,
  resolving included, and withdrawing a decision are accepted.
- Body: the schema (400 with up to five errors), at most 8 MiB, the project's product.
- The answer is the stored review and its new `ETag`; a no-op write keeps the version.

## Status

A case, and a screen of a design, has one status, worked out by the installation
(`domain/review-status.ts`) for the review, Home, the handoff, Matrix filters and checks. The
first that holds:

| Status | When |
| --- | --- |
| `approved` | Approved, and no person has commented or reopened a comment since; for a design's state at a later version, only where the approval [carries](designs.md#approvals-that-carry) |
| `changes` (Changes requested) | A person's comment is open or reopened |
| `fixed` (check it) | A person's comment is fixed and waits for them |
| `undecided` | Anything else |

A **person** is a signed-in account (`user:<id>`), a loopback browser (`local`) or the owner of
earlier releases (`admin`, also a comment without `by`). A token (`token:<id>`: a personal
access token, an MCP sign-in, the former push token, whoever it acts for) and a service account
(`service:<id>`) are not. A comment counts when a person wrote it or reopened it; an agent's
comment alone leaves the status as it was. An approval made with a token is still an approval.
Comments reopened before 0.32.0 carry no `reopenedAt` and do not end an approval. Deleting the
comment made after an approval brings the approval back.

In a design, each state has its own status, from the decision that covers it (its own, else the whole
screen's, which covers the states the screen had at the version decided) and the comments on it: those
made there and those whose fix names it as the `place`. So a comment ends only its own state's
approval (both states', when its fix moved it). A screen's status comes from its states: `approved`
only when every one is, else `changes`, then `fixed`, then `undecided`. A comment on a state the
screen no longer has ends no state's approval: it is one more part of the screen's status, held
against the screen's newest holding approval, so it shows when it is open or fixed and was said after.

`changes` was a decision before 0.32.0. Stored ones are still read (both databases, old
`review.json`, exports) and count for nothing; writing one is refused.

## Write rules

`mergeReview` compares the written file with the stored one; violations answer 422
`review_refused` naming up to five.

- Comments are never moved between cases; ids are unique; `revision`, `shot`, `sha256`, `pin`,
  `at` and `by` never change.
- A comment's author, while it is `open` or `reopened`, may change `text`, leave the comment out
  (delete it) or move it to `resolved` (no `resolution`). An Admin signed in may resolve anyone's,
  not change or delete it; an Admin's token may not. Each
  deletion writes an [audit](security.md#audit) row `comment_deleted`, without the text.
- Status: the agent moves `open`/`reopened` → `fixed` with a `resolution`; the reviewer moves
  `fixed` → `resolved` or `reopened` (stamping `reopenedAt`, `reopenedBy`).
- Only the reviewer adds comments and sets or clears decisions. The one decision to write is
  `approved`; a new `changes` is refused and says to add a comment.
- A new comment's `revision` is a revision id of the project, and its `shot` and `sha256`
  that revision's shot. A resolution's `revision` may be an id or label; the newest revision
  with that label is stored as its id, and an unknown label is refused (push first).
- A new decision records `decidedOn`: the named (or URL) revision and the case's shots in it.
  The same decision on another revision is recorded again, and so is an approval sent without
  `decidedAt` and `decidedBy` after something said since has ended it.
- The server stamps `at`, `by`, `resolvedAt`, `resolvedBy`, `reopenedAt`, `reopenedBy`,
  `decidedAt`, `decidedBy`, `decidedOn`. At most 20 revisions read per write, 50,000 comments, 4,000 characters each.
  Cases are sorted by id; empty cases are dropped.

## Review screen

- `useReview.ts` reads the review; `reviewEdits.ts` writes one edit at a time and on 409
  rereads and applies it once more or says why it no longer fits. A failed save is a banner
  with **Try again** (a comment's text stays in its box).
- The review is reread on window focus and every 30 s while visible (`useReviewChanged`); a
  newer version shows a banner with **Reload** and the count of newly fixed comments.
- `reviewState.ts` checks hashes: an open comment whose shot changed says so; a fixed comment
  is compared with the same shot in the resolution's revision; an approval whose shots changed
  says "The screenshot changed since you approved" and lists them.
- The loop ends in **Approve**, which asks first when comments are open. The reader's own open
  comment has Edit, Delete and Resolve.
- The side panel lists screens and states, each with why it waits, and filters them by that
  ([the Screens line](web.md#the-screens-line)). When every case is approved or has
  changes requested: "All N cases reviewed".
- **Undo** beside an approval writes the case without its decision.
- Authors show avatar and name (`app/people.ts`, `components/Avatar.tsx`; the token is `›_`).
- **Comment links** (`commentLink.ts`, `useCommentLinks.ts`): Review's link plus
  `comment=<id>`. **Copy link** copies it for the revision on screen and says "Link copied."
  in the status line, or shows the link in a read-only field when the clipboard is refused.
  Opening one opens Comments, scrolls to and focuses the comment, and pulses its pin once
  (not with reduced motion). An unknown comment says it may have been removed. Moving to
  another case or shot drops `comment=`.

Agents read with a token, keep the `ETag` and `PUT` the changed file with `If-Match`;
the user guide shows it with `curl`.
