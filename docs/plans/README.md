# Plans

Future work only. Nothing here describes current behaviour.

- [Roadmap](roadmap.md): delivery phases and accepted direction.
- [Backlog](backlog.md): open product work and questions awaiting review.
- `active/`: approved plans in progress. `proposed/`: plans awaiting approval.

| Plan | Status |
| --- | --- |
| [Viewer](active/viewer.md) | Active: phase D0, approved 13 December 2026; nothing built yet |
| [Review file](active/review-file.md) | Active: phase D0, approved 13 December 2026; decisions and comments agents resolve |
| [Viewer accessibility](proposed/viewer-accessibility.md) | Proposed: phase D0, built with the viewer; includes the implementing agent's prompt |
| [Foundations](active/foundations.md) | Active: approved 13 December 2026; a Docker Compose installation that runs anywhere: services, layout, stack, data, uploads, isolation, caching, access, upgrades, Git |
| [Home, empty, loading and error states](active/app-states.md) | Active: approved 13 December 2026; everything outside the viewer prototype, and the logo |
| [Design package](proposed/design-package.md) | Proposed: the file format phases D2 onward read and write |

Every plan carries a `Status:` line near the top. When a plan ships, move its behaviour
to [system](../system/README.md), its reasoning to a [decision](../decisions/) and its
measurements to [evidence](../evidence/README.md), then delete it.
