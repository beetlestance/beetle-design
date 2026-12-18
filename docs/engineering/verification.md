# Verification

Status: active. Formatting and linting are the only checks. No tests are written or run, and
there are no browser, container, store, supply-chain or documentation checks.

## The check

`npm run check` runs `prettier --check .` and `eslint --max-warnings 0 .`. CI runs it as
`ci/checks` in `.github/workflows/ci.yml` on every pull request and every push to `main`:
`npm ci`, then `npm run check`. `npm run format` fixes formatting.

`npm run build` builds the app and the backend; CI does not run it. The
[release workflow](../system/release.md) builds both images before publishing them, with
no smoke test and no vulnerability scan.

## Evidence rules

- Use exact-commit CI results first. Unknown or unavailable evidence stays unknown.
- Performance claims (for example the 20,000-shot grid) need a recorded measurement in
  [evidence](../evidence/README.md) at a named commit.
