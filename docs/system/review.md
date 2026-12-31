# Review state

One review per project of screenshots (decisions 014, 016; a design's is
[its own](designs.md#comments-and-decisions), and a
design [direction](designs.md#directions)'s are apart from the design's), stored in `reviews` (project, version, JSON,
updated at) and exchanged as `review.json` version 2
(`contracts/schemas/review-file.schema.json`). Code: `domain/review.ts`, `review-merge.ts`,
`review-decision.ts`, `review-status.ts`, `review-anchors.ts`, `review-legacy.ts`, `application/review.ts`,
`domain/look-approvals.ts`, `application/look-approvals.ts`, `application/look-queue.ts`,
`adapters/http/review-routes.ts`; screen in `web/src/features/review`.

## Operations

`GET` and `PUT /api/v1/projects/{p}/revisions/{r}/review.json` (`r` an id or `latest`; the
same review through any revision). With `Authorization: Bearer` the token acts as its person
(`token:<id>`, needing **comment and decide** to `PUT`, and also able to mark fixed where the
person may upload); otherwise a session acts as its account (`user:<id>` or `local`; stored
`admin` is the owner), and its `PUT` needs CSRF. Version 0 (never written) reads as
`{ version: 2, product, cases: {} }`; stored version 1 is upgraded on read. Every answer adds
`people` (`{ name, kind }` per actor, never an email), `statuses` (each case's [status](#status) at
revision `r`), `lapsed` (only when [newer screenshots](#approvals-and-newer-screenshots) ended some
approval there) and `you` (the actor reading); the viewer omits all four when saving.
Only `version`, `product` and `cases` go into the bounded PUT body.

- `ETag` is `"v<version>"`. `PUT` needs `If-Match`: missing 428 `precondition_required`,
  malformed 400, another version 409 `review_changed` (checked in the `UPDATE`).
- `GET` with `If-None-Match` of that `ETag` answers 304, so an open page's question every 30 s
  downloads nothing. The answer stays `no-store`: it says who is reading, so no cache keeps it.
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
| `approved` | Approved, and no person has commented or reopened a comment since; for screenshots at a later revision, only while they [look as approved](#approvals-and-newer-screenshots); for a design's state at a later version, only where the approval [carries](designs.md#approvals-that-carry) |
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

## Approvals and newer screenshots

A case's approval records its shots (`decidedOn`). At a later revision it holds while none of them
looks different there. Captures are matched as [Compare](comparison.md#comparison-index) matches
them; equal bytes are the same, and a pair with other bytes is the same when Review's
[changed regions](comparison.md#changed-regions) finds it not `visible`. One shot added or removed,
so also a theme or viewport, ends it. At the approved revision or an older one nothing is compared.
An approval with no recorded shots holds as before. Approvals made before this rule are judged by it.

| `lapsed.reason` | When | `shots` |
| --- | --- | --- |
| `changed` | A shot was added or removed, or looks different | Those |
| `comparing` | None is known to differ and some pair is not yet compared | The ones waiting |
| `approve-again` | None differs, and some pair cannot be compared (too large, undecodable, pictures gone) | Those |

A lapsed approval counts as none: the status is what the comments say. It is kept, and holds again at
a revision that looks as approved. Home counts the `comparing` cases apart (`latest.review.comparing`).
An approval sent without `decidedAt` and `decidedBy` is made again when it has lapsed.

**Comparing** happens only in the background, never in an upload's own path
(`application/look-queue.ts`): one pair at a time, through the same one-at-a-time service as the
comparisons people open, waiting while an upload is being checked or that service's queue is full.
Pairs are asked for after a publish (the newest revision), after a review write, once the backend
listens (every project's newest revision), and by any read that finds one missing, such as of a
revision in between. What is waiting is in memory, so a restart asks again. A pair that fails or
takes too long is tried again after 1 and then 10 minutes, then reads `approve-again` until a
restart. Answers are kept by the two hashes in `shot_verdicts` and never expire.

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
- Replies and the words of a reopening are appended to [`history`](#history).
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

## History

A comment of screenshots and of a design keeps what was done with it in `history`, inside the
stored comment (no migration), oldest first: `{ kind, at, by, text?, revision | version? }`.

| `kind` | Added when | `text` |
| --- | --- | --- |
| `fixed` | Marked fixed; with the revision or version of the fix | The note |
| `reopened` | Reopened | What is still wrong, when said |
| `replied` | Replied to, while not resolved | The reply, 1 to 4,000 characters |
| `resolved` | Resolved | |

`at` and `by` of the comment itself say when it was made; editing its words adds no step. A comment
from before histories has no `history`: its latest `resolution`, `reopenedAt` and `resolvedAt` are
read as its steps (`contracts/src/history.ts`), and they are written into it with the next step.
A history holds 200 steps: a reply past that is refused, and a fix, reopening or resolving leaves out
the oldest. A reply never changes the status, ends no approval and starts no agent. Whoever may
comment may reply, agents with **comment and decide** included. Deleting a comment deletes its history.

While a comment is not resolved, whoever wrote a `replied` step, or a `reopened` step with words, may
change its `text`, and nothing else of it (no fix note, no resolving). The status, the stamps, the
order, the decisions and the other steps stay, no step or "edited" mark is added, and the earlier words
are not kept. A step has no id: it is named by its `kind`, its `at` and its writer
(`repliesNamed` in `contracts/src/history.ts`). Where two steps share all three, such as two replies sent
in one `review.json` write, the panel offers no edit and the design's API refuses; a `review.json` write,
which names a step by its place in the history it sends back, can still change them.

In `review.json` a writer sends `history` back as read, or leaves it out. It may append
`{ "kind": "replied", "text" }` and, in the write that moves `fixed` to `reopened`, one
`{ "kind": "reopened", "text" }`; the installation stamps them (`domain/review-history.ts`). Of the
steps sent back, it may change only the `text` of its own `replied` or `reopened` ones (not to blank), on a
comment stored unresolved, in a write that leaves that comment's status.

An earlier release does not know `history`: its page refuses a review that has one.

## Review screen

- A comment shows its history (`components/CommentHistory.tsx`): with more than two steps the
  earlier ones fold behind **N earlier**. The fix that stands reads "Fixed in v2 by …". While an
  agent's reply is the last step of an unresolved comment, it reads "… asks, waiting for your answer".
- **Reply** (`components/CommentAnswer.tsx`) is on every unresolved comment. **Reopen** asks
  "What is still wrong?", which may be left empty. Escape closes either box; ⌘ or Ctrl+Enter sends.
- **Edit reply**, a pencil at the end of the reader's own reply or reopening words, opens them in the
  box the comment's own **Edit** uses; one edit box is open on a comment at a time. Saving says nothing
  on screen.
- `useReview.ts` reads the review; `reviewEdits.ts` writes one edit at a time and on 409
  rereads and applies it once more or says why it no longer fits. A failed save is a banner
  with **Try again** (a comment's text stays in its box).
- The review is reread on window focus and every 30 s while visible (`useReviewChanged`); a
  newer version shows a banner with **Reload** and the count of newly fixed comments.
- `reviewState.ts` checks hashes: an open comment whose shot changed says so; a fixed comment
  is compared with the same shot in the resolution's revision.
- A [lapsed approval](#approvals-and-newer-screenshots) is said above **Approve**: "Changed: …", then
  "Approved by <name>, <date>, before this change"; "Approve again, could not compare: …"; or
  "Approved by <name>, <date>, comparing with this version". A Viewer, who has no foot, reads it in
  the panel's status line. While something is comparing, the page reads the review again every 5 s
  and takes the answer as its copy, and Home does the same with the project list.
- The loop ends in **Approve**, which asks first when comments are open. The reader's own open
  comment has Edit, Delete and Resolve.
- The side panel lists screens and states, each with why it waits, and filters them by that
  ([the Screens line](web.md#the-screens-line)). When every case is approved or has
  changes requested: "All N cases reviewed".
- A screenshot comment keeps one ID while its composer is open. After a lost response the
  client refreshes the review. Resending the draft recognises the same author, revision, shot,
  hash, pin and text under that ID. Different content requires review. The page's writes of the
  review run one at a time, in the order pressed.
- A single approval checks the decision timestamp and the open comment IDs again when saving,
  including on conflict retry. A changed decision or an unseen open comment stops the save.
  **Undo** removes only the approval with the timestamp the reviewer saw.
- The right panel has [the switch **Screen** or **State**](web.md#review-featuresreview)
  (`scope=screen`). On Screen, **Approve N states** (`approveScreen` in `reviewEdits.ts`,
  `useScreenScope.tsx`) approves, in one write of the file, every state of the screen that is not
  approved and has a screenshot on the revision on screen, each on that revision. It always
  asks first, saying how many comments are open. It is off where Approve is off for one state
  (an older version, cleared pictures), and a Viewer has none. If, when the file is written,
  another decision was saved for one of those states or a comment was opened on one that the
  question did not count, nothing is written; a state approved meanwhile is left as it is. A state
  with no screenshot is never approved, and is said beside "N of M states are approved". It has no
  Undo: each state is undone on its own.
- Authors show avatar and name (`app/people.ts`, `components/Avatar.tsx`; the token is `›_`).
- **Comment links** (`commentLink.ts`, `useCommentLinks.ts`): Review's link plus
  `comment=<id>`. **Copy link** copies it for the revision on screen and says "Link copied."
  in the status line, or shows the link in a read-only field when the clipboard is refused.
  Opening one opens Comments, scrolls to and focuses the comment, and pulses its pin once
  (not with reduced motion). An unknown comment says it may have been removed. Moving to
  another case or shot drops `comment=`.

Agents read with a token, keep the `ETag` and `PUT` the changed file with `If-Match`;
the user guide shows it with `curl`.
