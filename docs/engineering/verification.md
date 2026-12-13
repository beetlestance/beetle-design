# Verification

Status: active. Lanes run in GitHub Actions in this repository
([decision 003](../decisions/003-standalone-product.md)), `.github/workflows/ci.yml`. Built so
far: **Fast** (`check`, `test`, `build`), part of **Container** (both images build and the
installation starts and answers) and **Interface** as `ci/a11y` and `ci/visual`, not yet
required ([browser checks](../system/browser-checks.md)). The other lanes arrive with the code they check.

## Required lanes

| Lane | Checks | Trigger |
| --- | --- | --- |
| Fast | Format, lint, typecheck, schema generation and drift, imports and cycles, size and documentation limits, unit tests | Every pull request |
| Bundle | Adapter fixtures, manifest validation, limit refusals (oversized, too many shots, paths outside the bundle), "not scanned" and "missing" reporting | Every pull request touching adapters or the manifest |
| Interface | Playwright screenshots of the viewer's own screens, axe WCAG 2.2 AA scan, keyboard navigation | Every pull request touching the viewer |
| Container | Image build, non-root, loopback-only serving, offline start | Image and release changes |
| Supply chain | Dependency and secret scan, license inventory, SBOM | Dependency and release changes |

## Evidence rules

- Use exact-commit CI results first. Unknown or unavailable evidence stays unknown.
- A local check does not substitute for a missing hosted result.
- Fixtures are synthetic. The Beetle Lab adapter is tested against a small checked-in
  sample in its format, not against the real repository.
- Performance claims (for example the 20,000-shot grid) need a recorded measurement in
  [evidence](../evidence/README.md) at a named commit.
