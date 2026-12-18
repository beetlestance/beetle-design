# Review state as built

Status: current. Part of [what is built](README.md). See decisions [014](../decisions/014-review-state-in-the-installation.md) and
[016](../decisions/016-one-review-per-project.md).

## Storage

One review per project, in `reviews` (project, version, JSON body, updated at). It is read
and written as `review.json` through any revision of the project. Version 0 means nobody has
written it yet: `GET` answers `{ version: 2, product, cases: {} }`. A body stored as version 1
is read as version 2 (`domain/review-legacy.ts`): a comment's label becomes the revision with
that label, a decision gets the revision current when it was made. A resolution stored with
a label is read as that revision's id (pushed by the resolution's time, else the next one);
a label no revision has stays as written. Code: `domain/review.ts`,
`domain/review-merge.ts`, `domain/review-decision.ts`, `domain/review-anchors.ts`,
`application/review.ts`, `adapters/http/review-routes.ts`, `adapters/sqlite/review-store.ts`.

## Operations

`GET` and `PUT /api/v1/projects/{p}/revisions/{r}/review.json`; `r` is a revision id or
`latest`. A request with an `Authorization` header must carry the push token and acts as an
agent (`token:push`). Any other request needs a browser session and acts as the reviewer:
its account, `user:<id>` on a network installation and `local` on a local one (stored `admin`
from earlier releases is the owner). Its `PUT` also needs CSRF and the exact `Origin`
([security](security.md)). Every answer adds `people`: each actor named in the review as
`{ name, kind }` (`owner`, `local`, `agent` or `former`), never an email; it is not stored.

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
- A new resolution's `revision` may be a revision id or label of this project; the id of the
  newest revision with that label is stored. A label no revision has is refused: push that
  revision first.
- A new comment's `revision` is a revision id of this project, and its `shot` and `sha256`
  are the case's shot in that revision's manifest.
- A new decision records `decidedOn`: the revision named there, or the one in the URL, and
  the case's shots in it from its manifest (none when the case has none). Sent `shots` must
  match. The same decision with another `decidedOn.revision` is recorded again.
- One write reads at most 20 revisions for new comments and decisions.
- At most 50,000 comments in all; at most 4,000 characters each (schema).
- The installation stamps `at` and `by` on new comments and resolutions, `resolvedAt` and
  `resolvedBy` when the reviewer resolves a comment, and `decidedAt`,
  `decidedBy` and `decidedOn` on decisions; values sent for unchanged items must match. Cases are
  sorted by id; a case with no comment and no decision is dropped.

## Agents over HTTP

An agent reads `GET .../review.json` with the push token, keeps the `ETag`, and sends the
changed file back with `PUT` and that `If-Match`; the answer is what the installation stored
(resolutions by revision id). The guide shows it with `curl`.

## Review screen

`web/src/features/review` reads the review with the revision (`useReview.ts`) and writes one
edit at a time (`reviewEdits.ts`): a new comment carries the shot, its SHA-256 and the revision
id on screen; Resolve or Reopen moves a fixed comment; Approve or Request changes sets the
decision with `decidedOn.revision` on screen. Comments and resolutions show the revision's
label (`useRevisionLabel.ts`: the one on screen at once, others from the revision API; an
unknown id shows its first 8 characters). On 409 it reads the review again and applies the
same edit once more, or says why it no longer fits. A failed save is a banner above the dock
("Approve was not saved: …", what the case still is) with **Try again** for a decision, Resolve
or Reopen, which sends the same edit again; a comment's text stays in its box. The copy on screen
does not change behind the reviewer's back: Review reads the review again when the window
regains focus and every 30 s while the page is visible (`useReviewChanged`), and when the
installation's version (ETag) differs from the one on screen and was read after it, a warning
banner says the review changed outside this browser, how many comments are newly fixed, and
offers **Reload**. Once every case in the revision has a decision, the case where the last one was
made shows "All N cases reviewed" with the totals and **Back to the first case**. An open comment whose SHA-256 differs from
the shot on screen says the image changed. A fixed comment compares its SHA-256 with the same
shot in the resolution's revision: "Fixed, but the screenshot in revision X is the one this
comment was made on", or that it changed there, or that X lacks the shot.
A decision whose recorded shots differ from the case's shots on screen says "The screenshot
changed since you approved" (or "since you requested changes") and lists the shots, marking
new and removed ones (decision 016). The queue runs: fixed comments waiting for the reviewer, open
comments whose image changed, cases with problems, open comments, the rest. Keys: `t`
comments, `c` comment, `r` request changes, `a` approve (with a check when comments are open).
Each comment shows its author's avatar and name; a fix reads "Fixed in <revision> by <name>",
a resolution "Resolved by <name>, <date>", a decision "Approved by <name>" or "Changes
requested by <name>" (`web/src/app/people.ts`, `components/Avatar.tsx`). The push token's
avatar is `›_`.

In the case list, choose **Problems first** for that queue or **Section order** for the case-list
order. All cases and Comments are side panels from under the top bar to the dock's top, closed
with ×. All cases says the review's progress (approved, changes, open comments, waiting for
you) and lists each case as a status circle for its decision and its id, with its comment
counts; Comments is titled "Comments · N" and starts with the decision line.

**Comment links** (`commentLink.ts` pure, `useCommentLinks.ts`): Review's link plus
`comment=<id>`, URL-encoded (`/projects/{p}/review?revision=&case=&shot=&comment=`). Each comment
has **Copy link** (link icon); it copies the link for the revision on screen and the comment's shot
when the revision has it, and the status line, a floating sentence above the dock, says "Link
copied."; a missing or refused clipboard shows the link there in a read-only field, selected
(Escape or × closes it). Once the review has loaded and the case has the comment, the panel opens
once, the comment scrolls into view, takes focus and keeps a neutral inset outline, and its pin
pulses once in its own colour (not with reduced motion); any status, any role. A comment the case
lacks leaves the case as it opens and says "That comment is not in this review; it may have been
removed."; a missing case keeps its card. Moving to another case or shot drops `comment=`.
