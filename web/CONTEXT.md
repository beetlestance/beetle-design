# web

The browser app, served by Nginx in the `web` image ([web](../docs/system/web.md)). React 19,
React Router 7, TanStack Query 5, Motion (`motion`), Geist from `@fontsource-variable/geist`. No Node APIs.

- Three pages (`vite.config.ts`): the app, and in `frame/` the design runtime in its sandbox
  (`runtime.ts`, `listen.ts`, `render.ts`, `protocol.ts` and `expand.ts`, which the app shares with it: components placed as
  the app reads them too, `features/design/drawn.ts`; `parsed.ts`, shared too, every parse of
  markup, into one inert document, and a component's source parsed once; `scoped.ts`, a component's own style; and `patch.ts`, which changes only the text where a
  load allows it)
  and the same with the checks (`check.ts`, `checks/`, axe-core; `checks/look.ts` is Break UI's,
  `fix/` finds a cause and tries CSS; `conditions.ts` is larger text and right to left); `measure.ts` says how each element is drawn, for Compare, and `paint.ts` what else it paints; `visible.ts` what of an element is seen, for outlines. The web build inlines the live runtime into
  `frame/index.html`. The worker build inlines the checks into its isolated frame.
- `preview/` is a handoff's `preview.html`, one file that opens from disk; `build/` inlines it and the frame's pages.
- Layout: `src/app` (router, query client, API client, `people.ts`, `account.ts`, `upgrade.ts`),
  `src/features/<name>`, `src/components` (shared chrome), `src/styles` (tokens, then app
  styles, `controls.css` and `frame.css` for what screens share), `container/` (Nginx config and headers; `/api/`, `/mcp`, `/oauth/` and `/.well-known/oauth-*` go to the backend, `/docs/` serves
  the built `site/`).
- Inputs: `/api/v1` only, through `getJson`, which checks every body with the contract's
  precompiled check; nothing unchecked reaches a view.
- Chrome is neutral grey (decision 012 in [decisions](../docs/decisions.md)); colour is for
  status only. Components use tokens, never hex.
- Review (`features/review`): `model.ts` is built once per revision; case and shot live in the
  URL, view choices in `localStorage`. Pure modules: `zoom.ts`, `reviewState.ts`,
  `reviewEdits.ts`, `revisions.ts` (the names v1, v2, …; `VersionPicker.tsx` lists them), `findingKeys.ts`, `commentLink.ts`, `components/shortcuts.ts`.
  `useReview.ts` holds the query and save; `useSelection.ts` the link's selection.
  Subfolders: `matrix/` (windowed grid: `windowing.ts`, `filters.ts`, `scale.ts`,
  `magnify.ts`), `lists/` (Coverage, Findings), `compare/` (`link.ts`, `data.ts`,
  `matching.ts`, `modes.ts`, `useComparing.ts`), `export/`, `help/`. `Guide.tsx` is the
  first-use guide; every menu is `components/Menu.tsx`; hover labels go through `tip()` and `components/HoverLabel.tsx`; icons in
  `components/Icon.tsx`; motion in `components/motion.tsx` (Motion), the bars and panels two views
  share in `glide.ts` and `travel.ts`, the old view held while the next draws in `Held.tsx` and
  `drawn.ts`, a picture held until the next in `Keep.tsx`, late pictures in `pictures.ts`.
- Design or Implementation (`features/sides`): `context.tsx` (both sides of the route's project and
  how they pair), `pairing.ts` (pure), `links.ts` (the same place on the other side), `data.ts` (the
  answer), `SideToggle.tsx`, `ScreenMenu.tsx`, `Nothing.tsx`; shared
  by both sides: `ViewBar.tsx` and `TalkButtons.tsx` (top bar), `MatrixPanel.tsx`, `MatrixBar.tsx`. Its
  parts in Review: `CaseSide.tsx`, `CaseRail.tsx`, `against/` (Compare with design),
  `matrix/absent.ts`, `lists/SideCoverage.tsx`; in designs, `NotInDesign.tsx`.
- Designs (`features/design`): `backgroundReads.ts` limits preview and history reads, `coverageSummary.ts` keeps completed counts for Home, `model.ts` parses one version's files; `data.ts` reads the head and
  keeps files by version id while
  something shows them; `view.ts` is the link; `LiveFrame.tsx` hosts the frame
  (`sharing.ts` sends a frame a version's styles, components, tokens and schema once);
  the Matrix mounts nearby or focused rows, sizes cells in `matrixSize.ts`, loads visible
  thumbnails in `matrixImages.ts` and magnifies one in `DesignLoupe.tsx`.
  `MarkedPreview.tsx` displays worker images and outlines for historical comments and saved screens in Checks.
  `useCoverage.tsx` loads each combination once;
  `quiet.ts` holds background drawing off while the reader is at work; `fields.ts` the content fields,
  worked out once; `DesignScreen.tsx` draws Matrix, Review, Findings
  or Coverage under `DesignTop.tsx`. Review's comments and decisions: `reviewData.ts`,
  `useReviewing.ts`, `DesignComments.tsx`, `DesignComposer.tsx`, `DesignTalk.tsx`, and
  `FrameMarks.tsx` for pins and outlines over a frame (`frame/marks.ts` finds the elements);
  Checks: `checkStore.ts` (jobs and results), `CheckRunner.tsx` (worker requests), `useChecks.tsx`,
  `findings.ts` (merging), `DesignChecks.tsx` (the panel);
  The list without a window: `listing.ts` puts together what Checks lists from a version's files and
  kept results, for `driver.ts`, from the modules the page uses (`checkJobs.ts`, `combos.ts`,
  `checkList.ts`, `componentRead.ts`, `breakUi/rowsOf.ts`, `stylesInUse/adding.ts`), which import no React;
  Checks' list, on both sides (`features/checks`): `ChecksView.tsx`, `ScreenRail.tsx`,
  `ProblemList.tsx`, `Detail.tsx`, `problems.ts`; its data from designs (`DesignChecksScreen.tsx`,
  `checkProblems.ts`, `breakUi/breakProblems.ts`, `showProblem.tsx`, `LivePicture.tsx`) and from
  screenshots (`review/lists/`: `ChecksScreen.tsx`, `problems.ts`, `showShot.tsx`, `ShotPicture.tsx`);
  Kept results: `results.ts`, `stamp.ts` (what a result came from), `styles.ts`, `remembered.ts`;
  Content meant to break a screen: `breaking/` (pure: `catalog.ts` and `values.ts` say what a
  field is given, `sets.ts` and `rounds.ts` make whole fixtures, `limits.ts` names what has no limit, `screen.ts` and `bound.ts` say
  what a screen shows; `store.ts` the run as the screens see it,
  `run.ts` one screen's run in the worker, `places.ts`, `attribute.ts` which field and how long, `group.ts` and `say.ts` what a
  finding is and says, `findings.ts`, `held.ts`);
  Break UI's screens: `breakUi/` (`useBreakLook.ts` what Review's board shows, `link.ts`,
  `ContentSelect.tsx`, `BreakPart.tsx` and `FindingView.tsx` in Findings,
  `BreakMarks.tsx` over the page, `DesignRun.tsx` and `rows.ts` on Checks, `sorting.ts`,
  `SortChoice.tsx`, `SortedList.tsx`);
  Parts in words: `partName.ts`; Inspect: `useInspect.ts`, `InspectOverlay.tsx`, `InspectPanel.tsx`,
  `inspectContent.ts`, and in the frame `inspect.ts` with `parts-protocol.ts`;
  Review's Stylesheet: `stylesheet/` (`pages.ts` what there is to show, `board.ts` its markup for the
  frame, `section.tsx` the panel's section, `StylesheetReview.tsx` the page under review,
  `StylesheetStage.tsx` the stage, `comments.ts` what a comment there is on);
  Hand off: `handoff/` (`data.ts`, `words.ts`, `HandoffDialog.tsx`);
  Compare: `DesignCompare.tsx`, `changes.ts` (from the files), `useLooks.ts` and `differences.ts` (as
  drawn); `features/home/DesignShot.tsx` draws Home's preview. `DesignControls.tsx` is Review's
  bottom bar. `components/ViewDock.tsx` (the bar) and `components/Segment.tsx` are shared with
  screenshot Review, as are `DockParts.tsx`, `ApproveFoot.tsx` and `StateSteps.tsx` (the panels' feet).
- Variants, a design's directions (`features/directions`): `VariantsScreen.tsx` (nothing to draw),
  `VariantsReview.tsx` with `useVariantsView.ts` (the link), `VariantsBoard.tsx`, `VariantColumn.tsx`,
  `VariantsRail.tsx`, `VariantsPanels.tsx`, `UseDialog.tsx`, `ClosedDialog.tsx`, `OldDirections.tsx`;
  `data.ts` (one list poll, files by head), `useVariant.ts` and `model.ts`. They are opened from
  `features/design/CompareButton.tsx`.
- Live updates (`features/live`): `useLive.ts` says whether a project's changes are being told, and
  reads again what is; `stream.ts` holds one stream for a browser's tabs.
- Home (`features/home`): the card grid with search and chips (`tally.ts`), upload activity, Add project, Remove
  (`components/ConfirmDialog.tsx`),
  Move to another organisation (`MoveProject.tsx`). `home/upload` is the .zip reader (`zip.ts`, `unpack.ts`),
  `send.ts` the push protocol (decisions 017, 018), `sniff.ts` routes Playwright output to
  `ImportDialog.tsx` and `staged.ts`.
- `features/installation`: Installation's General, Members, Service accounts, Tokens and
  Audit tabs (`member-data.ts` holds the members' reads, writes and wording,
  `machine-data.ts` the service accounts'; `Screenshots.tsx` which screenshots are kept).
- `features/project-settings`: `/projects/:project/settings`, its General and Checks tabs; Move and Remove are
  Home's dialogs, `components/ProjectName.tsx` the top bar's link to it, `features/design/textSize.ts` how the
  largest text reaches Break UI and the Content menu.
- `features/organisation`: `/organisations/:id`, its Members and General tabs (`data.ts` holds its reads
  and writes). `app/organisations.ts` keeps the organisation open on Home; `components/OrgSwitcher.tsx`
  is the switcher in the top bar, `components/NoAccess.tsx` what a person with no role sees.
- `features/tokens`: the token list and dialogs, on Installation's Tokens tab and at `/tokens`;
  `components/AccessSheet.tsx` is the form dialog they share with members, and
  `components/ConnectAgent.tsx` the agent row `/tokens` shares with Installation's General.
- `features/consent`: `/consent`, the MCP sign-in's consent screen.
- Roles (`app/account.ts`: `roleOn`, `runsInstallation`, `addsProjects`, `readsOnly`, `useReadOnly`): a Viewer of the
  route's project draws no write control; `components/words.ts` has what a Viewer is told.
- Theme (`components/Theme.tsx`, `public/theme.js` before first paint; the CSP allows no inline
  script).
