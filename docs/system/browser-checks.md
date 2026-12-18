# Browser checks

What runs in a real browser against a running installation: `browser/` (Playwright and
`@axe-core/playwright`, pinned in the root `package.json`). Plan:
[viewer accessibility](../plans/active/viewer-accessibility.md); lane: Interface in
[verification](../engineering/verification.md).

## What is checked

The installation holds the sample (`_sample`, under Examples) and one pushed project
(`tools/release/smoke.sh` pushes "Release Smoke", revision `browser`), so Home shows both
sections. No push can name `_sample`, so `tools/sample/install-next.sh` restarts the backend with
`BEETLE_DESIGN_SAMPLE_DIR` on the sample's second revision, `sample-2` (`build.ts --next`, mounted
by `tools/sample/next.compose.yml`: two inbox tasks edited in the light skin, Task detail's dark
phone shot added, Settings' dark phone shot removed); the startup step installs it as the
latest, so Review and the Matrix can compare. Each check visits the same
screens (`browser/screens.ts`) at 1440 × 900:

| Screen | Opened at |
| --- | --- |
| `home` | `/`: Projects, then Examples with the sample |
| `home-first-run` | `/`, the page's reads of the project list answered with Examples only (`page.route`): the first-run cards, then Examples |
| `home-add-project` | `/`, the **Add project** dialog open |
| `home-remove-project` | `/`, **Remove** on Release Smoke open (never confirmed) |
| `home-upload-playwright` | `/`, Add project, a synthetic Playwright .zip picked (`browser/upload-zips.ts`): **Import Playwright output**, revision `browser-check` |
| `home-upload-preview` | The same after **Check** (a kept dry run; nothing published): counts and notes, **Import** |
| `home-upload-refused` | `/`, Add project, a .zip that is neither kind: **Cannot import this archive** |
| `review` | `/projects/_sample/review?case=inbox` |
| `review-sample-moved` | `/projects/sample/review?case=inbox`, a link from before the move: "Nothing to review" with the link to the example |
| `review-comments` | The same, comments panel open |
| `review-pin-keyboard` | The same, `c` then **Place pin**, the point moved by → and ↓ (nothing sent) |
| `review-queue` | The same, **All cases** open (from the position in the review loop) |
| `review-comment-copied` | `?case=inbox&shot=inbox-light-desktop`, three synthetic comments (`browser/comments.ts`), comments panel open, **Copy link** on comment 2 pressed: "Link copied." |
| `review-comment-link` | The same with `comment=` of the fixed comment: panel open on it, focused, outlined |
| `review-comment-unknown` | The same with `comment=` of a comment the review lacks: the status line says so |
| `review-help-menu` | `?case=inbox`, the **Help** menu open |
| `review-labels` | `?case=inbox` with **Show labels** on (stored before the page opens) |
| `review-shortcuts-remap` | The same, **Keyboard shortcuts** open, **Change** on Approve and `t` pressed: "t is used by Comments" |
| `review-unknown-case` | `?case=checkout-empty`, a case the revision does not have |
| `review-guide` | The same, first-use guide open at step 1 (`?`) |
| `review-compare-picker` | `?case=inbox&shot=inbox-light-desktop`, **Compare with** open |
| `review-compare` | The same, comparing with `sample-1` (picked in the menu): Beside, changed |
| `review-compare-swipe` | The same in Swipe |
| `matrix-changed` | `?view=matrix`, **Changed since** on (it picks `sample-1`) |
| `matrix`, `coverage`, `findings` | `?view=matrix`, `coverage`, `findings` |
| `matrix-filters` | `?view=matrix&show=problems&problem=unscanned`, filter panel showing problem kinds |
| `matrix-no-match` | `?view=matrix&q=checkout`, no case matches the search |
| `docs` | `/docs/` |
| `review-export` | `?case=inbox`, All cases, then **Export comments** (axe only: no screenshot baseline yet) |
| `installation-viewers-local` | `/installation`, the Viewers row on a local installation ("Network only"; axe only). The network row, Viewer sign-in and read-only screens need an OIDC stack the smoke installation does not run; unit tests cover them |

- **axe** (`npm run a11y`, `checks/a11y.spec.ts`): every screen in the dark and the light
  theme, tags WCAG 2.0, 2.1 and 2.2 A and AA. Any violation of any impact fails, with one
  line per element; no rule is turned off.
- **Keyboard** (`checks/keyboard.spec.ts`, with `npm run a11y`): Tab reaches the chrome,
  **Add project**, each project and its **Remove** on Home, then the sample's under Examples, and the path, screens, review loop and
  **Approve** in Review, in that order; arrow keys and End move focus cell by cell in the
  Matrix grid, `z` opens the magnifier and `/` focuses the filter panel's search; Escape closes the magnifier and returns from the panel to the grid; **Add project** is a dialog that keeps Tab inside and Escape closes (focus back on its button), the comments panel
  and the case list; the Remove dialog keeps Tab inside and Escape cancels it, focus back on **Remove**; **Import Playwright output** keeps Tab inside and Escape closes it, focus back on **Add project**;
  `?` opens the guide with focus on **Next**, and Escape closes it, focus back where it was; `e` opens
  **Export comments** from All cases with focus on Close, and Escape returns to its button;
  Enter or ↓ opens **Compare with**, Home and End move in it, Escape returns to its button; the
  Swipe handle moves 5% with an arrow key and to its ends with Home and End; **Help** opens on
  Enter with focus on Guide, ↓ moves to Keyboard shortcuts and Show labels, Escape returns to
  it; **Keyboard shortcuts** keeps Tab inside, and with single keys off `l` does nothing while
  Alt+Shift+L opens All cases; `c` then Shift+Tab reaches **Place pin**, whose point takes focus
  with a visible outline, moves 10 px with → and 1 px with Shift+↓ (the status line says where),
  is not covered by anything, returns to Place pin on Escape, and on Enter is placed with focus on
  the text naming the pin.
- **Verification** (`checks/verify-*.spec.ts`, with `npm run a11y`; the in-page measurements are
  `checks/inspect.ts`): the plan's requirements, by measurement. Focus: every Tab stop on ten
  screens, both themes, shows an outline or ring of 3:1 against what is behind it (or a light
  ring beside a dark one, over the screenshot) that nothing covers; the seven dialogs never let
  Tab reach the page behind; All cases, Comments and the case details give focus back on Escape;
  the unpinned dock shows while focused, Tab reaches each control, and on a touch screen the
  first tap shows it without pressing a hidden control. Meaning: anything in a status colour has
  a status word (nine screens, both themes); the dock's groups, Help, Show labels and the loop
  carry pressed, expanded and checked states; the screenshot's text alternative names the case,
  skin and viewport (and Before or After); each pin's comment says where it is pinned and each
  finding mark names its rule; opening a case is announced ("Case 2 of 6: title") and so is a
  saved decision (the save is answered by `page.route`, so the installation's review is
  unchanged); a hover label hides on Escape, can be hovered, and stays. Size and motion: every
  control on every viewer screen is 24 × 24 CSS px or has the spacing WCAG 2.5.8 allows (inline
  links and the keyboard pin point are its documented exceptions); eleven screens opened at
  1440 × 900, then narrowed to 640 × 400 (200% of 1280 × 800) and 320 × 256, neither scroll
  sideways nor have a control cut off or covered; with reduced motion nothing animates or
  transitions; text fields have a 3:1 boundary. Defects not yet fixed are listed in
  `verify-layout.spec.ts` (`KNOWN`, `FAINT_FIELDS`) and expected to fail, so a fix shows up as an
  unexpected pass; the [plan](../plans/active/viewer-accessibility.md) records them.
- **Screenshots** (`npm run visual`, `checks/visual.spec.ts`): each screen in the dark theme
  against `browser/baselines/<screen>.png`. Up to 0.2% of pixels may differ (per-pixel
  threshold 0.2) for anti-aliasing. Arrival times are masked.

All runs share one browser session (`session.setup.ts`): the backend allows ten session
exchanges a minute per address. The comment-link screens answer the page's reads of the sample's
`review.json` with the comments added (`page.route`), so the installation's review and every
other screen stay as they are. The session marks the first-use guide as seen, so it shows
only in `review-guide`.

## Where it runs

`browser/run.sh <command>` runs the command in the Playwright container pinned by digest
(`mcr.microsoft.com/playwright:v1.66.0-noble`, the same version as `@playwright/test`; the
script refuses a mismatch), always as `linux/amd64`, with host networking so `127.0.0.1`
reaches the installation's published port. No browser is installed on the machine. The same
baselines passed under `linux/arm64` when they were made, so emulation is only for certainty.
Dependabot leaves `@playwright/test` alone: it moves with the image by hand.

In CI, `ci/a11y` and `ci/visual` (one matrix job in `.github/workflows/ci.yml`) build both
images, start the stack and push with `smoke.sh`, install `sample-2` with `install-next.sh`, then run `browser/run.sh npm run a11y` or
`visual`. On failure the HTML report, screenshots, diffs and axe results
(`dist/browser/report`, `dist/browser/results`) are uploaded as the `browser-<check>`
artifact. Neither is a required check yet.

## Screen readers

`.github/workflows/screen-readers.yml` (not a required check; on request only until its
first runs pass, then also on pull requests that touch `web/`) runs `npm run screen-readers` with
Guidepup (`@guidepup/guidepup`, `@guidepup/playwright`, pinned; the setup CLI from npx at an exact
version): VoiceOver with WebKit on macOS and NVDA with Firefox on Windows. No Docker there: the
config (`browser/screen-readers/playwright.config.ts`) starts the built backend on a fresh data
folder with the sample and serves `dist/web` with `vite preview`, which proxies `/api` as the dev
server does; global setup imports a synthetic ten-case project (`ten-cases.ts`). Four paths
(`paths.ts`): move through the ten cases and hear each title; open a comment link and hear the
comment; place a pin from the keyboard and hear its point; approve and hear it saved. Keys go to
the page through Playwright; the screen reader listens (`heard.ts`: Guidepup's capture, its phrase
log and last phrase), so its own key handling (browse mode, VoiceOver commands) is not tested. A
phrase passes when it appears anywhere in what was said, ignoring case and punctuation. The phrase
logs (`dist/screen-readers/phrases`) are always uploaded as `screen-readers-<reader>`. Never run it
on a machine whose screen reader someone uses.

## Running and updating baselines

Start an installation from local images and import the second project, then run a check:

```sh
npm ci
docker build --target backend -t beetle-design-backend:local .
docker build --target web -t beetle-design-web:local .
BEETLE_DESIGN_BACKEND_IMAGE=beetle-design-backend:local BEETLE_DESIGN_WEB_IMAGE=beetle-design-web:local \
  BEETLE_DESIGN_INSTANCE=browser tools/release/smoke.sh browser
BEETLE_DESIGN_BACKEND_IMAGE=beetle-design-backend:local BEETLE_DESIGN_WEB_IMAGE=beetle-design-web:local \
  BEETLE_DESIGN_INSTANCE=browser tools/sample/install-next.sh
browser/run.sh npm run a11y
browser/run.sh npm run visual
browser/run.sh npm run visual:update     # after a deliberate change to a screen
```

`BEETLE_DESIGN_PORT` moves the installation and `BEETLE_DESIGN_URL` tells the checks (both
default to 4570). After `visual:update`, look at every changed PNG and commit them with the
change. Remove the stack with `docker compose down --volumes` (same instance).
Docker Desktop needs host networking turned on (Settings, Resources, Network).

## Acceptance measurement

`npm run measure:matrix` (with the installation's Compose variables
set as for `smoke.sh`) writes the 20,000-shot bundle (`tools/acceptance/matrix-bundle.ts`,
deterministic), imports it, then runs the `measure` project natively (`BROWSER_PLATFORM`, never
emulated): time to the first Matrix cell and thumbnail, a scroll through every row with frame
lengths and long tasks, the most cells and elements in the DOM (it fails above 400 cells), the
JavaScript heap, and the time Review, Coverage and Findings take to open. Results go to
`dist/browser/measure.json`; recorded runs are in [evidence](../evidence/2026-12-13-matrix-20000.md).
It takes about ten minutes, so it is not a CI job.

## Fixed by the first run

axe found, and the code now fixes: muted text below 4.5:1 (`--mute` raised to `#8a8a8a`
dark and `#6b6b6b` light, no hue added), the light warning colour (`--warn` `#8a6311`), the
case position button whose name did not contain its visible "1 / 6" (now "1 of 6"), list rows
whose names did not repeat their visible text (WCAG 2.5.3), and push commands that scrolled
sideways without keyboard access (they wrap now).
