# Decision 025: Imports read what standard tools generate

Status: accepted, 17 December 2026. Built as described in [imports](../system/imports.md)
([retired plan](https://github.com/beetlestance/beetle-design/blob/cc95e1d/docs/plans/active/standard-imports.md)).

## Context

The `beetle-lab` import format required hand-kept `CASES*.md` lists and findings from files
only one repository wrote. When the lists drifted from the screenshots, Review showed false
missing shots and unlisted cases, and no real input ever gave a finding a box. Playwright and
axe-core already produce everything an import needs.

## Decision

- **The JSON report is the input.** Playwright's JSON report records neither passing
  screenshots nor `snapshotPathTemplate`, so the suite attaches each screenshot with
  `testInfo.snapshotPath`. There is no template setting.
- **No hand-written lists.** Cases, sections (the first describe, else the spec file), skins
  (projects) and viewports (image widths) come from the report. A shot one skin has and
  another lacks is missing there; `test.fixme(…, 'reason')` is "not captured" and expects
  nothing.
- **A scan belongs to the screenshot it names** (`shot`), else to the screenshot attached just
  before it in the same test result.
- **Boxes only when measured.** A node's `boundingRect`, measured on the page the screenshot was
  taken of, becomes the box. Otherwise the finding keeps its selector and HTML and says why it
  is not measured.
- **Failed comparisons are imported.** The expected image is the shot, the reviewed baseline;
  this run's actual and diff are its evidence, shown through the existing comparison modes.
- **The `beetle-lab` format is gone**, with no deprecation period or compatibility code.

## Consequences

- A test skipped in some projects only showed its shots as missing in those projects, as the
  manifest had no per-skin expectation. Later: a case's optional `expectedSkins` leaves those
  skins out, so their cells read not captured.
- Other generated outputs (Lighthouse, Storybook `index.json`, Argos, BackstopJS) can follow
  under the same rule.
