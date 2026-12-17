# Backlog

Status: active. For the shipped product see [system](../system/README.md) and the
[changelog](../../CHANGELOG.md).

| Work | Status and outcome |
| --- | --- |
| busybox exception | Remove the CVE-2026-38754 entry from `.trivyignore.yaml` once Alpine 3.24's aarch64 index has busybox 1.37.0-r33 or later and a release has checked it; it expires on 31 January 2027 either way. |
| Viewers follow-ups | Viewers shipped ([security](../system/security.md#viewers)). Still open: browser checks (axe and screenshots, both themes) for the network Viewers row, the sign-in cards and a Viewer's Home and Review need an OIDC provider in the browser stack; the approved `viewers-*` screenshots join [design/reference](../design/README.md). Only the local row is checked today. |
| Viewer accessibility | [Proposed follow-ups](proposed/viewer-accessibility.md) cover shortcut settings, keyboard pinning, visible labels and manual verification. |
| Review completion | Decide whether to add an all-cases-reviewed summary, Home review progress and a browser download of `review.json`. Agents already exchange it over HTTP. |
| Review links | Decide how to link a specific comment directly. Case, shot and finding links already exist. |
| Installation lifecycle | Specify and test backup, restore and upgrade recovery for SQLite and blobs. Startup applies forward migrations. |
| External services | [Proposed](proposed/external-services.md). Add optional PostgreSQL, S3-compatible storage, and Redis through environment variables, with migration guidance for existing installations. |
| SQLite ownership | Evaluate the planned database worker against measured main-thread contention. |
| OIDC operations | Document owner recovery and issuer or client changes. Record an authenticated upgrade smoke for an existing installation covering owner sign-in, review deep links, persisted data and the push token. |
| Standard imports follow-ups | Shipped ([decision 025](../decisions/025-imports-from-standard-output.md)). Still open: an end-to-end dry run against a real Playwright suite, recorded in [evidence](../evidence/README.md) as counts only; the interface screenshots joining [design/reference](../design/README.md) once synthetic ones exist; per-skin expectations, so a test skipped in some projects only is not shown as missing there. |
| Browser upload of tool output | **Upload a bundle** on Home could accept Playwright archives through the HTTP import ([imports](../system/imports.md)), which agents already use. |
| D2 design packages | [Proposed](proposed/design-package.md). Decisions on interactive states, reusable components and imports remain open. |

The [roadmap](roadmap.md) covers future Git-backed workspaces, live rendering, built-in
checks and contract export. Beetle Lab integration beyond bundle import can be revisited
when the D3 check engines exist.
