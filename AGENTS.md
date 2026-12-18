# beetle-design implementation rules

Read the documentation map ([docs/README.md](docs/README.md)) and the assigned plan
first. Current behaviour lives in `docs/system/`; future work in `docs/plans/`. A plan
never describes current behaviour.

- Standalone public product. Do not depend on any private service, and do not name or
  describe private infrastructure in this repository. CI is GitHub Actions in this
  repository only.
- Beetle Lab is an optional integration through its public API, never a requirement.
- One task, one worktree/branch, explicit file ownership. No nested delegation.
- Workers do not push, merge, rebase, switch, reset, deploy, change rulesets or use real
  credentials.
- Keep production modules <=400 lines and functions <=80 lines/complexity 10.
- Use strict types and validate every boundary: bundle files, HTTP, agent requests.
  Never hide errors or fake success.
- Bound reads, image sizes, file counts and output. Treat imported bundles and design
  files as untrusted input.
- Use synthetic data and task-owned temp directories and ports.
- Checks are formatting and linting only (`npm run check`): no tests are written or run.
  Return exact commits, changed paths, the check's exit, failures and limitations.

Required inherited parent policy: no push without explicit authorization; no repeat
heavy build when relevant exact-commit CI already exists; preserve user data and
Git metadata; bounded task-owned caches; no global dependencies.

See [docs/engineering/](docs/engineering/conventions.md) for details.
