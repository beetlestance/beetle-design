# web

The browser app, served by Nginx in the `web` image. React 19, React Router 7, TanStack
Query 5, Geist from `@fontsource-variable/geist`. No Node APIs (architecture check).

- Layout: `src/app` (router, query client, API client), `src/features/<name>`,
  `src/components` (shared chrome), `src/styles` (tokens, then app styles), `container/`
  (Nginx config and security headers; `/docs/` serves the built `site/` with its own CSP).
- Inputs: `/api/v1` only, through `getJson`, which checks every body with the contract's precompiled check; nothing unchecked reaches a view.
- Chrome is neutral grey ([decision 012](../docs/decisions/012-neutral-viewer-chrome.md));
  colour is for status only, amber for the mark only. Components use tokens, never hex.
- States follow [web system docs](../docs/system/README.md#web): no loading line before
  400 ms; an unreachable installation is a banner with Retry, never an empty list.
- Review (`src/features/review`): the model (`model.ts`) is built once per revision; the
  case and shot live in the URL, view choices in `localStorage`; a free zoom is not stored (`zoom.ts` pure, `useStageZoom.ts`, `usePinch.ts` the non-passive pinch listeners). Images only by hash.
  Matrix (`review/matrix`, `?view=matrix`) reuses the model; it is windowed by fixed sizes
  (`windowing.ts`), so only visible rows and columns and the focused cell are in the DOM.
  Filters (`filters.ts`, pure, in the link's query) choose the cases and columns `buildLayout`
  lays out, with the fold (`more=1`, also in the link); `scale.ts` is Fit, the steps and the pinch's stepping (`useMatrixPinch.ts`); `magnify.ts` the loupe's arithmetic; `FilterPanel.tsx` the side panel, `MatrixTools.tsx` the toolbar.
  Coverage and Findings (`review/lists`, `?view=coverage|findings`) are pure groupings
  (`coverage.ts`, `findings.ts`) shown in `WindowedList`, which reuses the Matrix windowing
  with one tab stop per list. `finding=` in Review is a stable key (`findingKeys.ts`: rule, shot,
  selector, else the box on a 16 px grid; a missed box key takes the nearest box within 16 px); boxes keep the shot's proportions (`FindingMarks.tsx`).
  Comments and decisions: `reviewState.ts` (checks on load, queue groups, shots changed since
  a decision, a fixed comment against the revision with the fix) and `reviewEdits.ts` (edits re-applied after a 409) are pure; `useReview.ts`
  holds the query and the save; `useRevisionLabel.ts` turns a revision id into its label and shots; `commentLink.ts` (pure) and `useCommentLinks.ts` are Copy link and `comment=` (`useSelection.ts` holds the link's case, shot, finding and comment); `review/export` is Export comments (`data.ts` its two reads, `RenderedReport.tsx` reads the Markdown back as React elements).
  `Guide.tsx` is the first-use guide (seen-mark in `localStorage`; tests and browser checks set
  it): it dims chrome layers by `data-part`, never the screenshot, and makes the rest inert;
  `useScreenGuide` opens it from step 2 on Matrix and the lists. Hover labels: `tip("Label (keys): hint")` on a control, one `components/HoverLabel.tsx`; line icons in `components/Icon.tsx`. Help (`review/help`): the menu, Show labels (`components/ShortLabel.tsx`, `data-labels`) and the Keyboard shortcuts dialog; `components/shortcuts.ts` (pure) and `settings.ts` (stored) say which key does what, and `useReviewKeys` asks them.
  Comparison (`review/compare`, [comparison](../docs/system/comparison.md)): `link.ts` (`before=`, `mode=`), `data.ts` (queries), `matching.ts` and `modes.ts` (pure), `useComparing.ts` (Review's state); Matrix's side is `matrix/useMatrixCompare.ts` and `changes.ts`.
- Theme (`components/Theme.tsx`): the choice in `localStorage`, else the system's; `public/theme.js` sets `data-theme` before the first paint (the CSP allows no inline script).
- Home (`src/features/home`): projects with thumbnails, review progress and Remove (`RemoveProject.tsx`, in the
  shared modal `components/ConfirmDialog.tsx`), the upload activity (polled while an
  upload is open or checking) with Remove on refused uploads through `deletePath` (session
  CSRF token), Add project with the push commands and **Upload screenshots**, and **Examples**
  (`Examples.tsx`; ids starting with `_`, split in `projectGroups.ts`) below Projects; the first-run
  card stays until a project of one's own arrives. `review/MovedSample.tsx` links an old `sample` link to `_sample`. `home/upload` is a small .zip reader (`zip.ts`, `unpack.ts`) with
  hard limits, and `send.ts` runs the push protocol with `write` (CSRF): batches of small
  files, four requests in flight, three tries each; decisions 017 and 018. `sniff.ts` reads only the central directory: a bundle takes that path, Playwright output opens `ImportDialog.tsx` (`useImportDialog.ts`; `staged.ts` checks once with `keep=true`, then publishes the staged id), anything else is refused. `components/Account.tsx` is Home's account menu; `features/installation` the Installation page (its Viewers row: `Viewers.tsx`, `allow-list.ts`); `app/people.ts` names actors. A Viewer's session is read only (`useReadOnly` in `app/account.ts`): write controls are not drawn, `components/ReadOnly.tsx` says so, and `useCommenting` answers `c`, `a` and `r` with a sentence; a session that ended goes to the sign-in card (`onSessionEnded`).
- Test: `npx vitest run web`; `test/helpers.tsx` answers fetch by method and path.
