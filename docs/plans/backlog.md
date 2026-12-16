# Backlog

Status: active. For the shipped product see [system](../system/README.md) and the
[changelog](../../CHANGELOG.md).

| Work | Status and outcome |
| --- | --- |
| D1 revision comparison | [Proposed](proposed/revision-comparison.md). Choose a layout in the local prototype at `prototypes/d1/index.html`. |
| D1 comment export | [Proposed](proposed/comment-export.md). Review Markdown preview and export, and decide whether D1 includes direct GitHub publishing. |
| Viewer accessibility | [Proposed follow-ups](proposed/viewer-accessibility.md) cover shortcut settings, keyboard pinning, visible labels and manual verification. |
| Review completion | Decide whether to add an all-cases-reviewed summary, Home review progress and a browser download of `review.json`. Agents already exchange it over HTTP. |
| Review links | Decide how to link a specific comment directly. Case, shot and finding links already exist. |
| Board comparison | Decide whether to add swipe or image difference for comparisons within a revision. Review already supports side-by-side board and skin comparisons. |
| Installation lifecycle | Specify and test backup, restore and upgrade recovery for SQLite and blobs. Startup applies forward migrations. |
| External services | [Proposed](proposed/external-services.md). Add optional PostgreSQL, S3-compatible storage, and Redis through environment variables, with migration guidance for existing installations. |
| SQLite ownership | Evaluate the planned database worker against measured main-thread contention. |
| OIDC operations | Document owner recovery and issuer or client changes. Record an authenticated upgrade smoke for an existing installation covering owner sign-in, review deep links, persisted data and the push token. |
| HTTP-only operation | [Active](active/http-only.md). Steps 1 to 3 are built: startup migrations, the [import route](../system/imports.md) and no command line; the 0.3.0 release is next; the browser's **Upload a bundle** could later accept Beetle Lab and Playwright archives through it. |
| D2 design packages | [Proposed](proposed/design-package.md). Decisions on interactive states, reusable components and imports remain open. |

The [roadmap](roadmap.md) covers future Git-backed workspaces, live rendering, built-in
checks and contract export. Beetle Lab integration beyond bundle import can be revisited
when the D3 check engines exist.
