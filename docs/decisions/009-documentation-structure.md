# Decision 009: documentation structure

Status: accepted, 13 December 2026, adopting Beetle Lab's decision 017.

## Decision

Organise `docs/` by the question each folder answers, with one owner per fact:

| Folder | Answers | Changes when |
| --- | --- | --- |
| `system/` | What is built now | The code changes, in the same commit |
| `plans/` | What will be built | The plan changes; deleted when it ships |
| `decisions/` | Why a choice was made | Never; superseded by a new record |
| `evidence/` | What was measured, at which commit | Never; new evidence is a new file |
| `guides/` | How to develop from source | The development workflow changes |
| `engineering/` | How to work on the code | The process changes |

Only the README map stays at the top of `docs/`. Limits: authored pages 180 lines,
contracts 220, decisions 80, `CONTEXT.md` 40. `system/` may not say "pending"; every plan
carries a `Status:` line; evidence names a commit.

User documentation is written separately once there is a product to use, and served by
the product itself.

## Why

Beetle Lab moved to this structure after its older documents mixed current behaviour,
plans and status lines that went stale. Starting a new product with it avoids repeating
that, and lets agents load only the page a task needs.

## Consequences

A documentation check enforces folder rules and limits once the repository has tooling.
Until then, reviewers enforce them.
