# Backlog

Status: active. For the shipped product see [system](../system/README.md) and the
[changelog](../../CHANGELOG.md).

| Work | Status and outcome |
| --- | --- |
| D1 revision comparison | [Active](active/revision-comparison.md), approved 16 December 2026: the Before picker in the path, Before and After in Review with Swipe, Diff and changed regions, and Changed since in Matrix. Being built: the backend (revision list, comparison index, changed regions) is in; the screens are next. |
| D1 comment export | [Active](active/comment-export.md): copy Markdown first; direct publishing is on the roadmap ([decision 021](../decisions/021-comment-export-copy-first.md)). |
| Identity and viewers | D1 records who made each comment and decision; Viewers follow right after D1 ([decision 022](../decisions/022-identity-then-teams.md)). Needs a plan; it settles where the account lives in Review (the prototype has it on Home only, so signing out from Review means going Home). |
| Viewer accessibility | [Proposed follow-ups](proposed/viewer-accessibility.md) cover shortcut settings, keyboard pinning, visible labels and manual verification. |
| Review completion | Decide whether to add an all-cases-reviewed summary, Home review progress and a browser download of `review.json`. Agents already exchange it over HTTP. |
| Review links | Decide how to link a specific comment directly. Case, shot and finding links already exist. |
| Installation lifecycle | Specify and test backup, restore and upgrade recovery for SQLite and blobs. Startup applies forward migrations. |
| External services | [Proposed](proposed/external-services.md). Add optional PostgreSQL, S3-compatible storage, and Redis through environment variables, with migration guidance for existing installations. |
| SQLite ownership | Evaluate the planned database worker against measured main-thread contention. |
| OIDC operations | Document owner recovery and issuer or client changes. Record an authenticated upgrade smoke for an existing installation covering owner sign-in, review deep links, persisted data and the push token. |
| Browser import of tool output | Shipped in 0.3.0: imports over HTTP ([imports](../system/imports.md)). Next, the browser's **Upload a bundle** could later accept Beetle Lab and Playwright archives through it. |
| D2 design packages | [Proposed](proposed/design-package.md). Decisions on interactive states, reusable components and imports remain open. |

The [roadmap](roadmap.md) covers future Git-backed workspaces, live rendering, built-in
checks and contract export. Beetle Lab integration beyond bundle import can be revisited
when the D3 check engines exist.
