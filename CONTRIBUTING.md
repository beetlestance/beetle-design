# Contributing to Beetle Design

Only members can contribute to this repository. The [MIT licence](LICENSE) covers use,
modification and redistribution. The [roadmap](docs/plans/roadmap.md) explains what is planned.

## Member workflow

1. Read [AGENTS.md](AGENTS.md), the [documentation map](docs/README.md) and the system
   document for your area. Check the assigned plan if there is one.
2. Start from `integration` in a dedicated worktree and branch. Agree on file ownership.
   Keep examples synthetic and work in task-owned directories with separate ports.
3. Use Node.js 24.12 or newer. Install the locked dependencies with `npm ci` and follow
   [the local launch guide](#local-launch) to run the workbench locally.
4. Update the area's system document and [changelog](CHANGELOG.md) in the same commit
   as the implementation. For interface changes, follow the [design reference](docs/design/README.md)
   and include before and after views for every affected screen in the pull request.
5. Run `npm run check` and report its exit code, exact commits, changed paths and any
   remaining uncertainty. This runs Prettier and ESLint. The repository does not run
   a type check or automated tests. Use `npm run format` for formatting fixes.
6. Target `integration` for squash review. Maintainers promote batches to `main`
   through the [release process](docs/system/release.md).

Keep credentials, customer designs, logs containing user data and private deployment
details out of issues, screenshots and commits. See [Security](SECURITY.md) for sensitive reports.

## Local launch

From a fresh worktree with Node 24.12 or later, choose two consecutive unused ports.
The example reserves 4810 for the web app and 4811 for the API.

```sh
npm ci
npm run dev -- 4810
```

The launcher builds missing preview and CLI files, installs the bundled examples on first
start and prints one JSON line with `web`, `api` and `data` after both listeners start.
Agents can read that line directly. Open the printed web URL. Ctrl+C stops both services.
The same worktree and port reuse the same synthetic data. Choose another port pair for
a fresh installation. The launcher ignores inherited `BEETLE_DESIGN_*` settings.

| Symptom | Action |
| --- | --- |
| Address in use | Choose a different pair. Leave other worktrees running. |
| Stale handoff preview or downloadable CLI | Stop the launcher, run `npm run build:web` or `npm run build:cli` for the affected artifact and start again. |
| Backend edits have no effect | Restart the launcher. Vite refreshes web changes only. |
| Renderer is unavailable | The local launcher starts web and backend only. Use the [Compose setup](README.md#quick-start) for isolated Chromium. |

Use `npm run dev -- --help` for the command summary. For separately managed processes,
build both artifacts above, then start the backend with `BEETLE_DESIGN_DATA=.agent-work/data
BEETLE_DESIGN_LISTEN_HOST=127.0.0.1 npm run dev:backend` and the frontend with `npm run dev:web`
in a second terminal. The defaults use ports 4571 and 4570 respectively.
