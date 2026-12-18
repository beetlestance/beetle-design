# Task execution

Open work is in the [backlog](../plans/backlog.md); code rules in
[conventions](conventions.md).

## Before code

1. A plan in `plans/proposed/` is reviewed and approved.
2. For interface work, an HTML prototype with two to four options is reviewed and one
   option approved. It starts from the approved prototype's styles, and once approved
   the other options are deleted and its screenshots join the
   [design reference](../design/README.md).
3. The plan moves to `plans/active/`, its decisions are marked accepted, and the first
   task is cut with one observable outcome.

## During a task

Integrate through squash pull requests to `integration`, each with `ci/checks` (format and
lint) passing; it does not have to be up to date, so ready pull requests merge without
rerunning CI. A pull request from `integration` to `main` runs the check once on the batch and is merged
by rebase, so each squash commit lands on `main` as it was; `integration` is then reset to
`main`. `main` takes no other pull requests. For each task, record the outcome, base commit, owned paths and required decisions.
Use one task branch or worktree. No tests are written or run; see [verification](verification.md).

A pull request that changes the interface shows each changed screen as before and after,
and compares it with its [reference screenshot](../design/README.md); a difference is
listed there with its reason or fixed.
Once the viewer exists, it reviews its own screenshots with a bundle.

Do not push, merge or release without explicit approval. Passing checks do not authorise
promotion.

## Handoff

Current commit and dirty state, accepted evidence with its scope, open failures, the next
ready action and cleanup state. Remove clean task branches and worktrees after
integration.
