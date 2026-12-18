# Accessibility verification, 18 December 2026

Follow-up 4 of the [viewer accessibility plan](../plans/active/viewer-accessibility.md): each
requirement, the check that verifies it and the result. The checks are described in
[browser checks](../system/browser-checks.md).

## Tested build

- Source: `integration` at `6469b22` (release 0.10.0 and the arm64 busybox exception) with the
  commit that adds this record (its fixes included).
- Installation: both images built from that working tree, the Compose stack with the sample, the
  Release Smoke push and the sample's second revision (`smoke.sh`, `install-next.sh`), as in CI.
- Browser: Chromium in the pinned Playwright container (`v1.66.0-noble`, linux/amd64, emulated on
  an arm64 Mac), 1440 × 900 unless stated.
- Screen readers: not run on this machine (no Windows; VoiceOver was not turned on here). The
  four paths ran once against a local installation with a stand-in listener that reads focus and
  live regions in Firefox and WebKit (8 of 8 passed), which checks the paths, not the speech.

## Results per requirement

| Requirement | Check | Result |
| --- | --- | --- |
| Focus visible, 3:1, not covered, over the screenshot and around panels | `verify-focus`: every Tab stop on 10 screens, both themes | Pass after fixes (light theme: the screenshot's and finding marks' rings were 1.2:1) |
| Panel focus restoration | `verify-focus`: All cases, Comments, case details; `keyboard` for menus and dialogs | Pass after fix (All cases and case details left focus on nothing) |
| Dialog focus containment | `verify-focus`: 7 dialogs, 12 × Tab and Shift+Tab | Pass |
| Tab and dock navigation; dock while focused | `keyboard`; `verify-focus`: unpinned dock shown with focus, each control reached | Pass |
| Dock on touch | `verify-focus`: touch emulation (hasTouch, isMobile), tap on the hidden dock | Pass after fix (the tap pressed a hidden control) |
| Status without colour | `verify-meaning`: 9 screens, both themes | Pass |
| Accessible names and states | axe (names); `verify-meaning`: pressed, expanded, checked, shortcuts | Pass |
| Screenshot text alternative | `verify-meaning`: Review and Compare | Pass |
| Text for pins and findings | `verify-meaning`: comment list, finding marks, Findings | Pass |
| Announcements: case opened, decision saved | `verify-meaning` | Pass after fix (opening a case said nothing) |
| Tooltip dismissal and persistence (1.4.13) | `verify-meaning`: Escape, hover onto, stay | Pass after fix (the label vanished when hovered) |
| 24 × 24 targets (2.5.8) | `verify-layout`: every viewer screen | Pass (exceptions: inline links, the keyboard pin point) |
| 200% zoom (640 × 400) | `verify-layout`: 11 screens | 5 pass; 6 fail: Review (4 states), Matrix, Export comments (open) |
| Reflow at 320 px | `verify-layout`: 11 screens | 4 pass; 7 fail: Review (4 states), Matrix, Export comments, Home (open) |
| Reduced motion | `verify-layout`: 5 screens, and the pin pulse seen without it | Pass |
| Text contrast | axe, both themes | Pass |
| Control boundaries (1.4.11) | `verify-focus` (focus indicators); `verify-layout` (text fields) | Indicators pass; text fields 1.1–1.2:1 (open) |
| Screen readers | `screen-readers.yml`, VoiceOver + WebKit, NVDA + Firefox | First run (pull request #125): both readers failed to start ("VoiceOver not running", "NVDA is not running"); on request only until fixed |
| Usability judgement; physical touch device | Manual | Not done: needs a person |

## Open defects

Each is expected to fail in `verify-layout.spec.ts` (`KNOWN`, `FAINT_FIELDS`), so its fix shows
as an unexpected pass:

- Review and Matrix below 760 px: the screens, theme and Help controls are hidden (Help, Show
  labels and Keyboard shortcuts cannot be reached), the dock is wider than the window, and All
  cases covers the review loop and the dock. A narrow layout is a design change.
- Home at 320 px: the theme switch is cut off at the side.
- Export comments at 640 × 400 and below: its footer buttons cover the format choices.
- Text fields (upload revision, comment box, Matrix search) have a boundary of about 1.2:1; a
  3:1 boundary changes the approved neutral chrome and needs a design decision.

## Runs

- `npm run check`, `npm test` (693 passed, 39 skipped: the S3, Redis and PostgreSQL suites),
  `npm run build`: exit 0.
- `browser/run.sh npm run a11y`: 194 passed in 12.5 minutes (axe, keyboard and the 118
  verification checks; the 19 open defects failed as expected), exit 0.
- `browser/run.sh npm run visual`: 29 passed, exit 0; no baseline changed.
