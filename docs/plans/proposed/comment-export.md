# D1 comment export

Status: proposed, 15 December 2026. Review alongside the
[revision comparison plan](revision-comparison.md).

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

## Direct publishing option

Decide during review whether D1 also needs a direct **Publish** action. If accepted,
start with GitHub and a configured GitHub App installation scoped to permitted
repositories. The review owner selects an existing destination and confirms each
external write after seeing the exact payload. Store the remote comment ID for
the connection, destination and Design project, and update that comment on later
exports. Define recovery if posting succeeds but the response is lost before
recording the ID. Decide whether GitHub Enterprise or other providers follow.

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
- If direct publishing is approved, test authorization, stale previews, repeat
  export, concurrent confirmation and a lost provider response with a fixture.
