# Backlog

Status: active. For the shipped product see [system](../system/README.md) and the
[changelog](../../CHANGELOG.md).

| Work | Status and outcome |
| --- | --- |
| busybox exception | Remove the CVE-2026-38754 entry from `.trivyignore.yaml` once Alpine 3.24's aarch64 index has busybox 1.37.0-r33 or later and a release has checked it; it expires on 31 January 2027 either way. |
| Viewers follow-ups | Viewers shipped ([security](../system/security.md#viewers)). Still open: browser checks (axe and screenshots, both themes) for the network Viewers row, the sign-in cards and a Viewer's Home and Review need an OIDC provider in the browser stack. Only the local row is checked today. |
| Viewer accessibility | [Proposed follow-ups](proposed/viewer-accessibility.md) cover shortcut settings, keyboard pinning, visible labels and manual verification. |
| Comment links and Playwright upload | [Proposed](proposed/comment-links-and-upload.md); prototype states `links-*` and `upload-*` await approval. |
| Installation lifecycle | Specify and test backup, restore and upgrade recovery for SQLite and blobs. Startup applies forward migrations. |
| External services | Shipped ([decision 026](../decisions/026-environment-configured-services.md), [evidence](../evidence/2026-12-18-external-services-together.md)). Still open: one backend instance per installation; replicas need shared upload staging, job recovery and cross-instance coordination for publication and cleanup. No tool moves data back from PostgreSQL or the bucket. |
| Sample after a push | A push to project `sample` makes the next start install the shipped sample again as a new revision (`install-sample.ts` compares only the latest revision), contrary to "once" in [system](../system/README.md). Decide whether a later push should stop reinstalls ([evidence](../evidence/2026-12-18-external-services-together.md)). |
| SQLite ownership | Evaluate the planned database worker against measured main-thread contention. |
| OIDC operations | Owner recovery, issuer, client, secret and address changes, and an upgrade check are documented ([guide](../../site/src/content/docs/guides/oidc-operations.md), [security](../system/security.md#owner-binding-and-provider-changes)). Still open: record that upgrade check, run by the owner signed in on an existing network installation (owner sign-in, a review deep link, persisted data, the push token), as evidence. |
| Standard imports follow-ups | Shipped ([decision 025](../decisions/025-imports-from-standard-output.md)). Still open: the interface screenshots joining [design/reference](../design/README.md) once synthetic ones exist. |
| D2 design packages | [Proposed](proposed/design-package.md). Decisions on interactive states, reusable components and imports remain open. |

The [roadmap](roadmap.md) covers future Git-backed workspaces, live rendering, built-in
checks and contract export. Beetle Lab integration beyond bundle import can be revisited
when the D3 check engines exist.
