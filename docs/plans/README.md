# Plans

- [Roadmap](roadmap.md) records the delivery phases and accepted direction.
- [Backlog](backlog.md) tracks open work and questions awaiting review.
- Active plans are approved and in progress. Proposed plans await approval.

| Active plan | Scope |
| --- | --- |
| [Imports from standard tool output](active/standard-imports.md) | Playwright's own report and snapshots, axe-core results with optional boxes; drop the `beetle-lab` format |

D1 identity shipped ([security](../system/security.md#accounts-and-sessions)), then
Viewers ([security](../system/security.md#viewers),
[decision 024](../decisions/024-viewers-allow-list.md),
[retired plan](https://github.com/beetlestance/beetle-design/blob/bae1cc397981e0275b45bb992fd3dcd057be853c/docs/plans/active/viewers.md)).

| Proposed plan | Scope |
| --- | --- |
| [Viewer accessibility follow-ups](proposed/viewer-accessibility.md) | Requirements and manual checks beyond the current browser suite |
| [External services](proposed/external-services.md) | Optional PostgreSQL, S3-compatible storage, and Redis configured through environment variables |
| [Design package](proposed/design-package.md) | Format for live design packages from D2 onward |

The D0 viewer, review file, foundations, and app states are covered by the
[system docs](../system/README.md). Network OIDC is covered by
[security](../system/security.md). Every plan carries a `Status:` line. When it ships,
move shipped behaviour to [system](../system/README.md), preserve reasoning in
[decisions](../decisions/) and measurements in [evidence](../evidence/README.md), and
retire the plan. Carry unfinished work forward in the backlog or a follow-up plan.
