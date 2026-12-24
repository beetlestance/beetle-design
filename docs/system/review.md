# Review state

One review per project of screenshots (decisions 014, 016; a design's is
[its own](designs.md#comments-and-decisions), and a
design [direction](designs.md#directions)'s are apart from the design's), stored in `reviews` (project, version, JSON,
updated at) and exchanged as `review.json` version 2
(`contracts/schemas/review-file.schema.json`). Code: `domain/review.ts`, `review-merge.ts`,
`review-decision.ts`, `review-anchors.ts`, `review-legacy.ts`, `application/review.ts`,
`adapters/http/review-routes.ts`; screen in `web/src/features/review`.

## Operations

`GET` and `PUT /api/v1/projects/{p}/revisions/{r}/review.json` (`r` an id or `latest`; the
same review through any revision). With `Authorization: Bearer` the token acts as its person
(`token:<id>`, needing **comment and decide** to `PUT`, and also able to mark fixed where the
person may upload); otherwise a session acts as its account (`user:<id>` or `local`; stored
`admin` is the owner), and its `PUT` needs CSRF. Version 0 (never written) reads as
`{ version: 2, product, cases: {} }`; stored version 1 is upgraded on read. Every answer adds
`people` (`{ name, kind }` per actor, never an email; not stored).

- `ETag` is `"v<version>"`. `PUT` needs `If-Match`: missing 428 `precondition_required`,
  malformed 400, another version 409 `review_changed` (checked in the `UPDATE`).
- Body: the schema (400 with up to five errors), at most 8 MiB, the project's product.
- The answer is the stored review and its new `ETag`; a no-op write keeps the version.

## Write rules

`mergeReview` compares the written file with the stored one; violations answer 422
`review_refused` naming up to five.

- Comments are never deleted or moved between cases; ids are unique; `revision`, `shot`,
  `sha256`, `pin`, `text`, `at` and `by` never change.
- Status: the agent moves `open`/`reopened` → `fixed` with a `resolution`; the reviewer moves
  `fixed` → `resolved` or `reopened`. Nothing else.
- Only the reviewer adds comments and sets or clears decisions; `changes` needs a comment.
- A new comment's `revision` is a revision id of the project, and its `shot` and `sha256`
  that revision's shot. A resolution's `revision` may be an id or label; the newest revision
  with that label is stored as its id, and an unknown label is refused (push first).
- A new decision records `decidedOn`: the named (or URL) revision and the case's shots in it.
  The same decision on another revision is recorded again.
- The server stamps `at`, `by`, `resolvedAt`, `resolvedBy`, `decidedAt`, `decidedBy`,
  `decidedOn`. At most 20 revisions read per write, 50,000 comments, 4,000 characters each.
  Cases are sorted by id; empty cases are dropped.

## Review screen

- `useReview.ts` reads the review; `reviewEdits.ts` writes one edit at a time and on 409
  rereads and applies it once more or says why it no longer fits. A failed save is a banner
  with **Try again** (a comment's text stays in its box).
- The review is reread on window focus and every 30 s while visible (`useReviewChanged`); a
  newer version shows a banner with **Reload** and the count of newly fixed comments.
- `reviewState.ts` checks hashes: an open comment whose shot changed says so; a fixed comment
  is compared with the same shot in the resolution's revision; a decision whose shots changed
  says "The screenshot changed since you approved" (or requested changes) and lists them.
- Queue (**Problems first**): fixed comments, open comments whose image changed, cases with
  problems, open comments, the rest. **Section order** follows the case list.
- All cases and Comments are side panels; All cases shows progress and per-case status and
  comment counts. When every case has a decision: "All N cases reviewed".
- Authors show avatar and name (`app/people.ts`, `components/Avatar.tsx`; the token is `›_`).
- **Comment links** (`commentLink.ts`, `useCommentLinks.ts`): Review's link plus
  `comment=<id>`. **Copy link** copies it for the revision on screen and says "Link copied."
  in the status line, or shows the link in a read-only field when the clipboard is refused.
  Opening one opens Comments, scrolls to and focuses the comment, and pulses its pin once
  (not with reduced motion). An unknown comment says it may have been removed. Moving to
  another case or shot drops `comment=`.

Agents read with a token, keep the `ETag` and `PUT` the changed file with `If-Match`;
the user guide shows it with `curl`.
