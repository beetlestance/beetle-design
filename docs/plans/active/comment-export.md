# D1 comment export

Status: active, approved 16 December 2026: the first increment (copy Markdown) from the D1
prototype, option A ([decision 021](../../decisions/021-comment-export-copy-first.md)).
Direct publishing is deferred to the roadmap. Review alongside the
[revision comparison plan](https://github.com/beetlestance/beetle-design/blob/d9c6555d467825b9d417580b80d8ec38907569a9/docs/plans/active/revision-comparison.md), shipped in 0.4.0.

## Outcome

A reviewer can export selected feedback from a Beetle Design project to an existing
pull request thread or issue. Each item includes the case, capture, pinned revision
link and comment text. Reviewers can preview what will leave the installation.

## First increment

- From Review, select **Export comments**. Default to open and reopened comments
  relevant to the revision being reviewed. Show comments anchored to earlier
  revisions separately so the reviewer can deliberately include them. Exclude
  fixed and resolved comments.
- Preview one Markdown report grouped by case. Include the project and revision
  labels and the count of selected comments. Each entry has a stable export reference
  derived from its comment ID and a link pinned to the revision where it was left.
  Recipients need access to the Design installation to open the links.
- Offer **Copy Markdown** so the reviewer can paste it into an existing PR
  discussion or issue through the destination's own interface. Include a download
  option if clipboard access fails. A report can replace its earlier version in
  a thread. Stable references let the reviewer identify repeated items.
- Generate the preview through a session-protected, project-scoped API so browser
  and future integration clients use the same selection and output. Preview and
  download leave the review state unchanged.

## Direct publishing (later)

Deferred by [decision 021](../../decisions/021-comment-export-copy-first.md) to the
roadmap's **After the core phases**. When it is planned, start from the prototype's
option B: a GitHub App installation scoped to permitted repositories; the reviewer picks
an existing destination and confirms the exact payload; the remote comment ID is stored
per connection, destination and project and updated on later exports; recovery when the
post succeeds but the response is lost; GitHub Enterprise and other providers decided then.

## Prototype points to settle while building

- The entry point: **All cases**, beside the review's other whole-project actions, and
  `e`. The rebuilt prototype showed that the comments panel is per case and hidden when a
  case has no comments, so it is the wrong place for an export of every case.
- Authors: each item and the report header name who wrote the comment, once comments carry
  an identity ([decision 022](../../decisions/022-identity-then-teams.md)).
- Plain text: escape Markdown and turn mentions, URLs and issue numbers into code spans,
  as prototyped, or a fenced block.
- A comment whose revision was removed: export it without a link, or link the case in the
  current revision.
- Recipients open links only once Viewers exist ([decision 022](../../decisions/022-identity-then-teams.md));
  the report says the links need access to the installation.

## Acceptance

- With mixed comment states and multiple revisions, the preview lists only
  eligible selected comments, grouped in deterministic case order.
- The same selection produces the same report and references. Each link contains
  the original revision and capture identifiers and opens a still-available
  capture. A missing capture is reported in the preview.
- User-entered text renders as comment text. Export adds no mentions, image embeds,
  or external links supplied by comment text. The preview and the exported report
  contain the same information.
- Loading, no eligible comments, removed revisions and copy failure have explicit
  states. The keyboard can complete selection, preview and copy.
