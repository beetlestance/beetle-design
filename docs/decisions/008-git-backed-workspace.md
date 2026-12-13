# Decision 008: real Git underneath, plain words on top

Status: accepted, 13 December 2026. Applies from phase D5.

## Decision

A workspace is a real Git repository. The interface never requires Git knowledge:

| Git | Shown as |
| --- | --- |
| Branch | Exploration |
| Commit | Version, with the intent written as its message |
| Merge | Apply to main |
| Revert | Restore |

Saving creates quiet checkpoints for undo; a **named version** is a commit, created when a
person or agent finishes something meaningful. Checks run on every named version and
their results are kept beside it. Variants for side-by-side comparison live as files
inside one exploration; explorations are for whole directions or projects.

Prompts are not stored in design files. Durable guidance belongs in the design system
and agent skills; the intent of a change belongs in its version message.

## Why

Git gives diff, history, branching and rollback that already work, and lets developers use
their own tools. A home-grown version store would lock users in and need years to match.
Committing on every save would bury useful history, so checkpoints and named versions are
separate. Prompts in files tie the design to one tool and one moment.

## Alternatives

- A custom version store: rejected for lock-in and cost.
- Every save is a commit: rejected for noise.
- One branch per variant: rejected; ten branches to compare ten layouts is clumsy.

## Consequences

Export, clone and push to any Git host work at any time. Conflicts are avoided mainly by
agent locks ([decision 006](006-headless-agent-access.md)); when they happen, they are
shown as two versions to choose between, not as conflict markers.

## Review triggers

Revisit if non-developers find explorations confusing, or if repositories grow too large
from screenshots (consider Git LFS or keeping baselines outside history).
