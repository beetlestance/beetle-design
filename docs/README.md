# Documentation map

**This folder is internal.** It is for people and agents working on the code: plans,
decisions, contracts and evidence. User documentation lives in [site/](../site/src/content/docs) and ships with the installation.

Each folder answers one question and owns its facts once.

| Folder | Answers | Changes when |
| --- | --- | --- |
| [system/](system/README.md) | What is built now | The code changes, in the same commit |
| [plans/](plans/README.md) | What will be built | The plan changes; deleted when it ships |
| [decisions/](decisions/) | Why a choice was made | Never; superseded by a new record |
| [evidence/](evidence/README.md) | What was measured, at which commit | Never; new evidence is a new file |
| [guides/](guides/README.md) | How to develop from source | The development workflow changes |
| [engineering/](engineering/conventions.md) | How to work on the code | The process changes |
| [design/](design/README.md) | What the interface should look like | An approved design changes |

## Start here

| Need | Read |
| --- | --- |
| What the product is for | [Decision 001: product boundary](decisions/001-review-before-implementation.md) |
| Phases and direction | [Roadmap](plans/roadmap.md) |
| How D0 works | [Installation and viewer](system/README.md), [review state](system/review.md), [network sign-in](system/security.md) |
| D1 so far | [Revision comparison](system/comparison.md) (0.4.0), [comment export](system/comment-export.md); [identity](system/security.md#accounts-and-sessions) |
| The file format designs use | [Design package plan](plans/proposed/design-package.md) |
| Open work and questions | [Backlog](plans/backlog.md) |
| Code rules | [Conventions](engineering/conventions.md) |
| Checks (format and lint only) | [Verification](engineering/verification.md) |
| Task execution and handoff | [Workflow](engineering/workflow.md) |

## Decisions

| Record | Decision |
| --- | --- |
| [001](decisions/001-review-before-implementation.md) | Review the design before implementation; never ship design output as production code |
| [002](decisions/002-mit-license.md) | MIT license |
| [003](decisions/003-standalone-product.md) | Standalone: no Beetlestance infrastructure; Beetle Lab optional |
| [004](decisions/004-viewer-first.md) | Build the viewer before any editing |
| [005](decisions/005-framework-neutral-design-package.md) | Designs are framework-neutral HTML/CSS plus tokens, content schema and fixtures |
| [006](decisions/006-headless-agent-access.md) | Agents work through a local API, with locks a person can take over |
| [007](decisions/007-black-box-checks.md) | Checks run against the browser (DOM and network), never against source |
| [008](decisions/008-git-backed-workspace.md) | Real Git underneath, plain words on top |
| [009](decisions/009-documentation-structure.md) | Documentation structure, as in Beetle Lab |
| [010](decisions/010-application-stack.md) | TypeScript, React and Vite, served locally |
| [011](decisions/011-review-comments-as-agent-tasks.md) | Review one case at a time; comments are agent tasks in `review.json` |
| [012](decisions/012-neutral-viewer-chrome.md) | The viewer's own interface is neutral grey, colour only for status, surround chosen by the reviewer |
| [013](decisions/013-compose-installation.md) | A Docker Compose installation that runs anywhere: Nginx, Fastify, SQLite, screenshots stored once, port 4570 |
| [014](decisions/014-review-state-in-the-installation.md) | Review state lives in the installation; `review.json` is how agents read and write it |
| [015](decisions/015-browser-sessions.md) | One browser session per client. Decision 019 supersedes network pairing |
| [016](decisions/016-one-review-per-project.md) | One review per project, with comments and decisions tied to revisions |
| [017](decisions/017-browser-zip-upload.md) | Browser ZIP upload uses the same upload protocol |
| [018](decisions/018-upload-batches.md) | Upload batches for small files |
| [019](decisions/019-oidc-owner.md) | Network browser sessions use OIDC and one installation owner |
| [020](decisions/020-http-only-operation.md) | HTTP is the only interface; no command line, no operator commands |
| [021](decisions/021-comment-export-copy-first.md) | Comment export copies Markdown first; direct publishing later |
| [022](decisions/022-identity-then-teams.md) | Real identity now, then viewers, then team review |
| [023](decisions/023-approved-prototype-is-the-reference.md) | The approved prototype is the design reference; differences are decisions |
| [024](decisions/024-viewers-allow-list.md) | Viewers come from an allow-list and read only; every route declares its roles |
| [025](decisions/025-imports-from-standard-output.md) | Imports read what Playwright and axe-core generate; no hand-written case lists |
| [026](decisions/026-environment-configured-services.md) | PostgreSQL, S3-compatible storage and Redis are optional, each chosen by environment |
| [027](decisions/027-installation-lifecycle.md) | The tool backs up what it owns; upgrades migrate in place in one transaction; going back is restore plus previous images |

Authored pages stay within 180 lines, contracts within 220, decisions within 80 and
CONTEXT.md within 40.
