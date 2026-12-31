# beetle-design implementation rules

Read the [documentation map](docs/README.md), the system doc of the area you change and the
assigned plan. Current behaviour lives in `docs/system/`; future work in `docs/plans/`.

- Standalone public product. Do not depend on any private service, and do not name or
  describe private infrastructure in this repository. CI is GitHub Actions in this
  repository only.
- One task, one worktree and branch, explicit file ownership. No nested delegation.
  Workers do not push, merge, rebase, switch, reset, deploy, change rulesets or use real
  credentials.
- Flow: squash pull requests into `integration`; a batch goes from `integration` to `main`
  by rebase, then `integration` is reset to `main`. Do not push, merge or release without
  explicit approval.
- The only check is `npm run check` (Prettier and ESLint; `npm run format` fixes formatting),
  run by CI as `ci/checks`. No tests are written or run. Report exact commits, changed
  paths and the check's exit.
- Interface changes follow the [design reference](docs/design/README.md) and show each
  changed screen before and after in the pull request.
- Update the area's system doc and `CHANGELOG.md` with the code. No decision or evidence
  files.

## Code

- Strict types; validate every boundary (bundle files, HTTP, agent requests) against the
  JSON Schemas in `contracts/` (`npm run generate:contracts` after changing them). Never
  hide errors or fake success; "not scanned" and "not captured" are states.
- Bound reads, image sizes, file counts and output. Imported bundles and archives are
  untrusted; never follow a path outside them.
- One responsibility per module; each package has a short `CONTEXT.md`. No import cycles,
  deep private imports or `utils` buckets.
- Size guidance: modules about 400 lines, functions about 80 lines and complexity 10, at most
  5 parameters. Do not split code into forwarding helpers just to meet it.
- Interface: keyboard operable, WCAG 2.2 AA as the target, stable links to every case,
  token-only colours and sizes.
- Use synthetic data and task-owned temp directories and ports.

## Develop

Node 24.12 or later. Run `npm ci` in a fresh worktree, then `npm run dev -- 4810` with a
task-owned pair of free ports. The launcher builds missing preview and CLI files, starts web
and backend on loopback, and prints JSON with `web`, `api` and `data`. The API uses the next
port. Reuse the same port for the same data. Ctrl+C stops both services.
See [Local launch](CONTRIBUTING.md#local-launch) for rebuilding stale files and running Chromium.

`npm run build` builds
`dist/web` and `dist/backend`. The docs site in `site/` is its own package (`npm ci`,
`npm run dev`, `npm run build`, which fails on a broken link). The installation itself:
`cp .env.example .env && docker compose up -d --build`.

Inherited policy: no push without explicit authorization; no repeat heavy build when
exact-commit CI exists; preserve user data and Git metadata; bounded task-owned caches; no
global dependencies.
