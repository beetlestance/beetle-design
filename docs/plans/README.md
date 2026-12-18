# Plans

- [Roadmap](roadmap.md) records the delivery phases and accepted direction.
- [Backlog](backlog.md) tracks open work and questions awaiting review.
- Active plans are approved and in progress. Proposed plans await approval.

D1 identity shipped ([security](../system/security.md#accounts-and-sessions)), then
Viewers ([security](../system/security.md#viewers),
[decision 024](../decisions/024-viewers-allow-list.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/bae1cc397981e0275b45bb992fd3dcd057be853c/docs/plans/active/viewers.md)).
Imports from standard tool output shipped ([imports](../system/imports.md),
[decision 025](../decisions/025-imports-from-standard-output.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/cc95e1d/docs/plans/active/standard-imports.md)).
Optional PostgreSQL, S3-compatible storage and Redis shipped ([database](../system/database.md),
[storage](../system/storage.md), [transient state](../system/transient-state.md),
[decision 026](../decisions/026-environment-configured-services.md),
[evidence](../evidence/2026-12-18-external-services-together.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/3097aac/docs/plans/active/external-services.md)).
Comment links and Playwright upload on Home shipped ([review](../system/review.md),
[imports](../system/imports.md#staged-imports),
[retired plan](https://github.com/beetlestance/beetle-design/blob/69c1473/docs/plans/active/comment-links-and-upload.md)).
The sample's own Examples section on Home, under the id `_sample`, shipped ([system](../system/README.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/13c7739/docs/plans/proposed/sample-section.md)).
Backup and restore of the default installation and one-transaction upgrades shipped
([database](../system/database.md#backup-and-restore),
[decision 027](../decisions/027-installation-lifecycle.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/93d7642/docs/plans/proposed/installation-lifecycle.md)).

| Active plan | Scope |
| --- | --- |
| [Viewer accessibility follow-ups](active/viewer-accessibility.md) | Show labels, shortcut settings, keyboard pinning, then manual verification |

| Proposed plan | Scope |
| --- | --- |
| [Design package](proposed/design-package.md) | Format for live design packages from D2 onward |

The D0 viewer, review file, foundations, and app states are covered by the
[system docs](../system/README.md). Network OIDC is covered by
[security](../system/security.md). Every plan carries a `Status:` line. When it ships,
move shipped behaviour to [system](../system/README.md), preserve reasoning in
[decisions](../decisions/) and measurements in [evidence](../evidence/README.md), and
retire the plan. Carry unfinished work forward in the backlog or a follow-up plan.
