# Decision 004: build the viewer before any editing

Status: accepted, 13 December 2026.

## Decision

The first release is a viewer for review bundles ([plan](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/viewer.md)) that
writes only review decisions and comments ([decision 011](011-review-comments-as-agent-tasks.md)).
Live rendering, checks and the agent API come next. Direct
editing on a canvas comes last, and only if reviewers still need it.

## Why

Agents produce the designs; people review them. Most of the value is in seeing and
judging, not in drawing tools. Beetle Lab already has the inputs (470 screenshots,
197 cases, accessibility results, Penpot board names) and no single place to review them,
so a viewer is useful on its first day with real data.

A canvas editor is the most expensive part to build and the part existing tools
(Penpot, Figma, code-native canvases) already cover. Building it first would delay
everything that is actually missing.

## Alternatives

- Start with a full editor: rejected for cost and overlap with existing tools.
- Start with the checks engine: rejected; findings with nowhere good to review them
  repeat the report-folder problem.

## Consequences

The bundle manifest is the viewer's only input and is designed first. Every later phase
must still produce or consume that manifest, so the viewer keeps working as features grow.

## Review triggers

Revisit if reviewers using the viewer report that drawing, not reviewing, is their main
bottleneck.
