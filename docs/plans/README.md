# Plans

- [Roadmap](roadmap.md) records the delivery phases and accepted direction.
- [Backlog](backlog.md) tracks open work and questions awaiting review.
- Active plans are approved and in progress. Proposed plans await approval.

| Active plan | Scope |
| --- | --- |
| [Comment export](active/comment-export.md) | D1 export of selected review comments as Markdown; direct publishing later |
| [Revision comparison](active/revision-comparison.md) | D1 review of screenshot changes between two revisions of a project |

| Proposed plan | Scope |
| --- | --- |
| [Viewer accessibility follow-ups](proposed/viewer-accessibility.md) | Requirements and manual checks beyond the current browser suite |
| [External services](proposed/external-services.md) | Optional PostgreSQL, S3-compatible storage, and Redis configured through environment variables |
| [Design package](proposed/design-package.md) | Format for live design packages from D2 onward |
| [OIDC backchannel origin](proposed/oidc-backchannel.md) | Optional private origin for Design's server-side OIDC requests; browsers keep the public issuer |

The D0 viewer, review file, foundations, and app states are covered by the
[system docs](../system/README.md). Network OIDC is covered by
[security](../system/security.md). Every plan carries a `Status:` line. When it ships,
move shipped behaviour to [system](../system/README.md), preserve reasoning in
[decisions](../decisions/) and measurements in [evidence](../evidence/README.md), and
retire the plan. Carry unfinished work forward in the backlog or a follow-up plan.
