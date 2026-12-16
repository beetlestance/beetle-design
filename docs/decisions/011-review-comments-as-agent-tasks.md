# Decision 011: review comments are agent tasks in a file

Status: accepted, 13 December 2026. Where the file lives is amended by
[decision 014](014-review-state-in-the-installation.md): the installation stores the
review and exchanges it as `review.json`.

## Decision

The viewer's focus view reviews one case at a time at full size, and its comment bar
is the review: **request changes** needs a comment, **approve** does not. Decisions and
comments are saved in `review.json` next to the bundle, in phase D0, before any agent API
exists. An agent reads every open comment at once, fixes them, and marks each `fixed` with
the revision and a one-line note. Only the reviewer resolves or reopens. Each comment
records the screenshot's SHA-256, so the viewer can tell whether a "fixed" screen actually
changed.

The viewer has two working views: **Review** for focus and **Matrix** for overview across
cases. The separate inspector layout is dropped; its comparison tools live in Review's
toolbar.

## Why

Most of a reviewer's time with an agent goes to back and forth: describing a problem,
waiting, checking, describing the next one. Batched, structured comments turn that into
one pass for the agent and one verification pass for the reviewer. Recording what was
seen (revision and SHA-256) stops an agent from claiming a fix that changed nothing, and
lets the queue put "fixed, waiting for you" first.

Small thumbnails force repeated zooming even on an ultrawide screen; one case at full size
is where judgement happens. The matrix stays for finding gaps and comparing cases.

A file needs no server API, works with any agent already in the repository, and can be
committed and diffed.

## Alternatives

- Comments only from D1 or later: rejected; the batch loop is the main value and is
  cheap with a file.
- Three views (matrix, inspector, queue): rejected; inspector and queue overlap.
- Comments in an external tracker (issues, pull request threads): possible later as an
  export; rejected as the source because the screenshot, pin and hash context would be lost.

## Consequences

D0 writes a file, so it is no longer read-only. The review file has its own schema, limits
and concurrency rule ([plan](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/review-file.md)). The queue and decisions
are optional; Review also works as plain browsing.

## Review triggers

Revisit when several reviewers share a bundle, or if agents routinely edit fields they
should not.
