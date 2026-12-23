# Web app and docs site

The browser app in `web/src` (layout in [web/CONTEXT.md](../../web/CONTEXT.md)), served by
Nginx (`web/container/`). Every API body is checked against its contract before a view sees
it. Review state, comparison and export screens are in [review](review.md),
[comparison](comparison.md) and [comment export](comment-export.md).

## Home (`features/home`)

- No answer for 400 ms: "Opening projects". No answer or a contract break: "Beetle Design is
  not answering" with **Retry**, never an empty list.
- **Uploads** first (open with bytes and files sent, checking with images checked, polled
  every 2 s; refused with **Remove** and **Details** at `/uploads/{id}`), then **Projects**
  (three thumbnails, name, "Revision … · imported …", review progress, **Remove** behind a
  confirm dialog), then **Examples**: ids starting with `_`, not counted in Projects.
- With no project of one's own: cards **Push from a project** and **Upload screenshots** (a
  bundle .zip read by `home/upload` and sent like a push; Playwright output opens the
  [import dialog](imports.md#staged-imports)). **Add project** opens the same cards in a modal.
- An unknown `/projects/sample/...` link points to `_sample` with the same query.

## Chrome and Installation

Top right: **Docs** (`/docs/`), the theme button and, on Home, the account menu (email,
provider, **Installation**, **Sign out** over the network). The theme follows the system until
chosen; `localStorage`, applied before first paint by `public/theme.js` (`data-theme`).
Installation (`/installation`, `features/installation`): Access, Sign-in provider, Owner,
Viewers (add an email or `@domain`, remove with a confirmation saying how many sessions end;
"Network only" locally), Push token (**Manage push token**), Sessions with **Sign out** and
**Sign out everywhere**. A Viewer's session draws no write control and shows "Read only";
`c`, `a` and `r` say read only in Review's status line.

Text fields (the Viewers and import fields, the Matrix search, the comment box and the copied link) have a 3:1 boundary, `--field-line` (hover `--field-line-hover`), and a 1.5 px ink ring on focus; the comment box fills with `--float`.

## Review (`features/review`)

`/projects/{p}/review?case=&shot=&finding=&comment=&revision=&before=&mode=` opens the latest
revision unless named, one case at a time. Nginx serves `index.html` for any path.

- **Stage**: the shot beside its board or other skin, at Fit, Width, 1:1 or zoomed 10–800 %
  (pinch or Ctrl/⌘ + wheel around the pointer, not stored), on the chosen surround; images
  by hash, thumbnail first. Captions name only what path and dock do not.
- **Top**: the path (home icon, project, revision, **Compare with**, case); the middle pill
  (screens, theme, Help); the review loop (comments with open count, previous, position,
  next, comment, approve).
- **Dock**: skins, viewports, comparison modes (Beside, Alone, Swipe, Diff, Both skins), size,
  surround, Focus and pin, each with a hover label (on rest or focus, hoverable, Escape hides).
  Unpinned it hides until pointed at or focused; on touch the first tap only shows it.
- **Findings**: `finding=` is a stable key (rule, shot, selector, else the box on a 16 px
  grid; nearest box within 16 px). Boxes are buttons opening the finding's details; `i` lists
  the case's status and problems. A shot with run `evidence` shows baseline and **Actual · this
  run** in Beside, Alone, Swipe and Diff. A `known-issue` case with no shot is "Not captured".
- **Pins**: by click, or **Place pin** in the comment box (arrows 10 px, Shift 1 px in image
  pixels, Enter places, Escape returns; `pinPlace.ts`, `PinPlacer.tsx`), in Beside and Alone only.
  Each saved comment's pin is a button ("Show comment N", every skin): it opens the comments
  panel on that comment, which takes focus, and the pin pulses once (`useCommentLinks.show`).
- **Accessibility**: opening another case is announced ("Case 2 of 6: title"); Escape on a
  panel returns focus to its button. A five-step guide opens on the first Review in a browser
  and on `?`.
- **Keys**: `j`/`k`/arrows, `s`, `v`, `b`, `g`, `l`, `i`, `f`, `t`, `c`, `r`, `a`, `p`, `e`, `?`,
  Escape, `1`–`4`, `0` (Fit), Shift+`0` (1:1), `+`/`=`/`-`. None act in a field, with Ctrl/⌘ or
  while a dialog is open. **Keyboard shortcuts** (Help menu; `components/shortcuts.ts`,
  `localStorage` `beetle-design.shortcuts`) turns each off or remaps it to a free letter; with
  single keys off, Alt+Shift+key works by `event.code`. **Show labels** (`beetle-design.labels`,
  `data-labels`) puts a short name under each icon.

## Narrow layout

At 760 px and under (`styles/narrow.css`; wide windows are unchanged, see the
[design reference](../design/README.md)):

- **Top bar**: one pill, home / case (the project where no case is open), with a "⋯" button
  (`MoreMenu.tsx`). Its menu holds the project and revision, **Compare with a revision**
  (swaps the menu for the earlier revisions), the four screens, a Dark/Light switch, **Guide**,
  **Keyboard shortcuts** and the **Show labels** switch (the same `beetle-design.labels` setting as
  in the Help menu; the menu stays open as it is flipped). It is a menu button like Compare with: Enter, Space or ↓ open
  it, ↑ ↓ Home End move, Escape closes it back on the button. The screens pill is hidden, so the
  guide's screens step points at the "⋯" button instead ("Screens are in this menu") and its
  card sits at the end of the bar.
- **Review loop**: its own pill beside the bar from 561 px; its own full-width row at 560 px and
  under. Panels that open from the top (All cases, case details) start below it.
- **Dock**: spans the window and scrolls sideways inside its pill, faded at the edge with more.
- **Comments and the comment box**: a full-width bottom sheet, at most 62 % of the height, never
  over the review loop. At 560 px and under a first visit shows one image (Alone); a saved
  comparison choice wins. A single image sits in the middle of the height it may use.
- **Matrix**: no name column; each case's name is on its own line above its row and stays at
  the left while the columns, side by side without gaps, scroll together. Fit keeps tiles at
  least 120 px (150 px at 560 px and under) high, so columns scroll rather than shrink. The
  filter panel is the Filters button's overlay; the bundle counts are hidden.
- **Home** at 480 px and under: the wordmark and the account name show only their marks, and
  Add project spans the width; project rows stack.

## Matrix, Coverage, Findings

- **Matrix** (`?view=matrix`, `review/matrix`): cases by section, a row per variant, skin ×
  viewport across; lazy thumbnails at Fit or a step, cropped or whole, marked for findings,
  unscanned and missing. An ARIA grid windowed to the screen and the focused cell (20,000
  shots stay fast). The filter panel (always open on wide windows, an overlay at 760 px and
  under; `/` focuses search) holds search, Show (all, problems only and a chip per problem
  kind), **Changed since**, review state, skins, viewports and sections, all in the link. The
  toolbar has Fit and steps (pinch steps too), Crop or Whole, magnifier (`z`), more viewports
  (`more=1`), surround and the bundle counts.
- **Coverage** (`?view=coverage`): changed in run, missing, not captured, known issues,
  unlisted, no board, and unscanned shots per case.
- **Findings** (`?view=findings`): by rule, worst first, then case.
- Coverage and Findings rows have a fixed height and scroll inside the table after 12 rows.

## Nginx

Strict CSP (`default-src 'self'`, no inline script, no eval), `nosniff`,
`frame-ancestors 'none'`; hashed assets immutable, `index.html` `no-cache`. Schema checks are
precompiled Ajv code. Gzip for HTML, CSS, JavaScript and the comparison index only (no image,
no other API answer). `/api/v1/imports/` is passed unbuffered (4 GiB, 30 min).

## Docs site

`site/`: Astro Starlight with its own `package.json` and lock (not a workspace). Pages
describe only what is built. The `docs` stage of the `Dockerfile` builds it into the `web`
image at `/docs/`; the public copy uses `DOCS_SITE`, `DOCS_BASE=/design/docs` and an empty
`DOCS_APP_URL`. Its CSP (`site/csp-header.mjs` → `docs-csp.conf`) is the app's plus a SHA-256
per inline script and style Starlight emits, and `'wasm-unsafe-eval'` for Pagefind search. The
build fails on an inline event handler or a broken link.
