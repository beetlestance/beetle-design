# Design reference

Screenshots of the approved viewer prototype: what the interface should look like
([decision 023](../decisions/023-approved-prototype-is-the-reference.md)). An interface pull
request compares each changed screen with its reference. A difference is either listed
below with its reason or it is a defect.

The prototype shows a real bundle (Beetle Lab's own screenshots, 205 cases, four
viewports), so the content differs from the app's sample project. Compare the chrome:
layout, controls, icons, grouping and states.

| Screen | Dark | Light |
| --- | --- | --- |
| Home | [home-dark](reference/home-dark.png) | [home-light](reference/home-light.png) |
| Review | [review-dark](reference/review-dark.png) | [review-light](reference/review-light.png) |
| Review, All cases open | [review-queue-dark](reference/review-queue-dark.png) | [review-queue-light](reference/review-queue-light.png) |
| Review, comments open | [review-comments-dark](reference/review-comments-dark.png) | [review-comments-light](reference/review-comments-light.png) |
| Matrix | [matrix-dark](reference/matrix-dark.png) | [matrix-light](reference/matrix-light.png) |
| Coverage | [coverage-dark](reference/coverage-dark.png) | [coverage-light](reference/coverage-light.png) |
| Findings | [findings-dark](reference/findings-dark.png) | [findings-light](reference/findings-light.png) |
| Review, compared with a revision | [compare-dark](reference/compare-dark.png) | [compare-light](reference/compare-light.png) |
| Review, Diff with sizes that differ | [compare-diff-sizes-dark](reference/compare-diff-sizes-dark.png) | [compare-diff-sizes-light](reference/compare-diff-sizes-light.png) |
| Review, zoomed to 175 % | [review-zoom-dark](reference/review-zoom-dark.png) | [review-zoom-light](reference/review-zoom-light.png) |
| Review, Beside zoomed together | [review-zoom-beside-dark](reference/review-zoom-beside-dark.png) | [review-zoom-beside-light](reference/review-zoom-beside-light.png) |
| Installation, Viewers row | [viewers-a-installation-dark](reference/viewers-a-installation-dark.png) | [viewers-a-installation-light](reference/viewers-a-installation-light.png) |
| A Viewer's Home | [viewers-a-home-dark](reference/viewers-a-home-dark.png) | [viewers-a-home-light](reference/viewers-a-home-light.png) |
| A Viewer's Review | [viewers-a-review-dark](reference/viewers-a-review-dark.png) | [viewers-a-review-light](reference/viewers-a-review-light.png) |
| A Viewer opening a shared link | [viewers-a-link-dark](reference/viewers-a-link-dark.png) | [viewers-a-link-light](reference/viewers-a-link-light.png) |
| Sign-in refused (not on the allow-list) | [viewers-refused-dark](reference/viewers-refused-dark.png) | [viewers-refused-light](reference/viewers-refused-light.png) |
| Review, Copy link on each comment | [links-copy-dark](reference/links-copy-dark.png) | [links-copy-light](reference/links-copy-light.png) |
| Review, link copied | [links-copied-dark](reference/links-copied-dark.png) | [links-copied-light](reference/links-copied-light.png) |
| Review, a comment link opened | [links-open-dark](reference/links-open-dark.png) | [links-open-light](reference/links-open-light.png) |
| Review, link to a removed comment | [links-unknown-dark](reference/links-unknown-dark.png) | [links-unknown-light](reference/links-unknown-light.png) |
| Home, Upload screenshots | [upload-pick-dark](reference/upload-pick-dark.png) | [upload-pick-light](reference/upload-pick-light.png) |
| Home, Playwright output picked | [upload-playwright-dark](reference/upload-playwright-dark.png) | [upload-playwright-light](reference/upload-playwright-light.png) |
| Home, Playwright output checked | [upload-preview-dark](reference/upload-preview-dark.png) | [upload-preview-light](reference/upload-preview-light.png) |
| Home, Playwright import publishing | [upload-importing-dark](reference/upload-importing-dark.png) | [upload-importing-light](reference/upload-importing-light.png) |
| Home, upload refused | [upload-refused-dark](reference/upload-refused-dark.png) | [upload-refused-light](reference/upload-refused-light.png) |
| Review, labels off | [a11y-labels-off-dark](reference/a11y-labels-off-dark.png) | [a11y-labels-off-light](reference/a11y-labels-off-light.png) |
| Review, Show labels on | [a11y-labels-on-dark](reference/a11y-labels-on-dark.png) | [a11y-labels-on-light](reference/a11y-labels-on-light.png) |
| Review, labels on with hover | [a11y-labels-on-hover-dark](reference/a11y-labels-on-hover-dark.png) | [a11y-labels-on-hover-light](reference/a11y-labels-on-hover-light.png) |
| Review, labels on touch | [a11y-labels-touch-dark](reference/a11y-labels-touch-dark.png) | [a11y-labels-touch-light](reference/a11y-labels-touch-light.png) |
| Keyboard shortcuts | [a11y-shortcuts-dark](reference/a11y-shortcuts-dark.png) | [a11y-shortcuts-light](reference/a11y-shortcuts-light.png) |
| Keyboard shortcuts, single keys off | [a11y-shortcuts-off-dark](reference/a11y-shortcuts-off-dark.png) | [a11y-shortcuts-off-light](reference/a11y-shortcuts-off-light.png) |
| Keyboard shortcuts, remapping | [a11y-shortcuts-remap-dark](reference/a11y-shortcuts-remap-dark.png) | [a11y-shortcuts-remap-light](reference/a11y-shortcuts-remap-light.png) |
| Review, placing a pin by keyboard | [a11y-pin-keyboard-dark](reference/a11y-pin-keyboard-dark.png) | [a11y-pin-keyboard-light](reference/a11y-pin-keyboard-light.png) |
| Review, pin placed by keyboard | [a11y-pin-placed-dark](reference/a11y-pin-placed-dark.png) | [a11y-pin-placed-light](reference/a11y-pin-placed-light.png) |
| Home, Examples below Projects | [sample-section-dark](reference/sample-section-dark.png) | [sample-section-light](reference/sample-section-light.png) |
| Home, a fresh installation with Examples | [sample-section-only-dark](reference/sample-section-only-dark.png) | [sample-section-only-light](reference/sample-section-only-light.png) |
| A Viewer's Home with Examples | [sample-section-viewer-dark](reference/sample-section-viewer-dark.png) | [sample-section-viewer-light](reference/sample-section-viewer-light.png) |

## What the reference shows

- **Top bar:** three floating pills. The path (home icon / project / case) on the left;
  the screens, a sun or moon theme button and a **?** guide icon in the middle, with the
  current screen filled; the review loop on the right in Review.
- **Review dock:** grouped controls, icons with tooltips: skin, viewport, comparison, size
  (Fit, Width, 1:1), surround, focus and pin.
- **Matrix:** a side panel on the left with search, Show (All cases, Problems only),
  Review status, Skins and Viewports as toggle chips, and Sections with counts that jump
  to the section. Across the top of the grid: Fit with steps, Crop or Whole, the
  magnifier, the more-viewports toggle, the surround and the bundle counts.
- **Each fact once:** the path chip names the revision compared with and the dock names
  the skin, viewport and mode, so the status line and captions do not repeat them. The
  status line is the kind chip and one short fact; only Beside has captions.
- **Zoom:** a pinch or ⌘/Ctrl + scroll zooms the screenshot alone, around the pointer;
  the pills and dock keep their size and the dock shows the percentage.

## Intended differences

| Difference | Reason |
| --- | --- |
| Changed regions are outlined on After only, not on Before too | Comments and pins act on After; Swipe at 1:1 on a region shows Before there |
| No single key opens **Compare with** | Keys `r` (request changes) and `b` (comparison) were taken; Tab, Enter and ↓ reach it |
| Matrix tile flags read **added** and **ambiguous**, not "new" and "2 captures" | The words of the comparison API, the status line and the docs |
| **Both skins** while comparing shows After in each skin, with pins read-only | It is not a Before and After pair; pins are placed in Beside and Alone only |
| Narrow windows (under 760 px) follow the app's own layout | The prototype was drawn for desktop widths only |
| No Export, Import or Simulate agent links in All cases | Prototype-only helpers; review state lives in the installation (decision 014) |
| Home's top-right pill has **Docs** and the theme button, no Logo options | Logo options was a prototype helper; Docs links the user guide |
| The open-comments count on the Comments icon is neutral, not blue | Decision 012: colour only for status and pins |
| Matrix's **Problems only** shows a chip for each kind of problem | Keeps the earlier filters reachable: findings, known issue, missing, not in case list, not scanned |
| Matrix's case rows name the title and id with problem marks, not the note | The app's row heads are kept; the note is in Review's case details |
| Matrix's **Filters** button shows on narrow windows only, where the panel is an overlay | On wide windows the panel is always open, as in the reference |
| Home's project rows have **Remove** beside the open arrow | Remove was added after the prototype; it asks first |
| Home titles the page **Home** and lists uploads under their own **Uploads** heading above **Projects** | An upload is not a project yet and may name none; a refused one stays until removed |
| An upload's row says when it started, not "uploading now" or when it was refused | The installation records when an upload started; it also shows the checking state |
| The case's problem dot in the Review path has no "+N" | The count is read out and every problem is in the hover label |
| Sign-in says "Sign in" without the provider when the provider cannot be read | The page can always start sign-in |
| Sign-in cards name no email: **Set up the owner** names `BEETLE_DESIGN_OIDC_OWNER_EMAIL`, **No access to this installation** says "the account you signed in with" | The sign-in page is public and its address can be shared; an email is never put in either |
| Sign-in also has cards for an expired or failed sign-in, an unreachable provider and too many attempts | Every way a sign-in can end has a page, not raw JSON |
| Coverage and Findings rows have a fixed height (one line, or two for long details, then "…") and lists scroll inside their table after 12 rows | Windowed rows keep 20,000-shot bundles fast |
| Coverage chip dots use the status tones (amber, grey), not purple and blue | Decision 012: hue only for status |
| All cases in Section order keeps the section headings | Sections are how that order is read |
| All cases rows show comment counts ("1 fixed · 2 open") | They say which comments wait for the reviewer |
| All cases reviewed has no Export review.json or Copy the instruction | The review lives in the installation (decision 014); agents read it through the API |
| The refused-upload page lists Project, Started and Reason, not File, Field, Found and Limit | The installation records the refusal as one reason |
| A failed comment save has no **Try again** in its banner | The comment box keeps the text; its Send is the retry, so nothing is saved twice |
| An unknown case's dock shows only size, surround, focus and pin | Skins and viewports belong to a case |
| Matrix's "no cases" and "nothing changed since" states stay centred | Only no-match is in the prototype |
| **Export comments** sits at the foot of **All cases** (and `e`), not at the foot of the comments panel | The comments panel is per case and hidden when a case has no comments; the export covers every case |
| Home on a local installation shows an **Owner** account pill (Installation, no Sign out) | The prototype draws the account for a network installation only; locally the Installation page still needs a way in |
| A Viewer's Home keeps the **Home** title with the **Read only** note beside it, not a **Projects** title | Every role sees the same page structure |
| Read-only keys (`c`, `a`, `r`) say so in Review's status line, not a separate toast | The status line is where Review says what happened |
| A Viewer's link opens the comments panel; the owner's does not | A Viewer cannot pin, so the comments are what the link is for |
| The unverified-email card is the same for every account once an owner exists | The answer must not reveal who is on the allow-list |
| **Manage push token** opens the push token dialog; the row says **Not set** until one exists | The prototype's button did nothing and showed only the set state |
| An account that is no longer the owner reads **Former account**; an owner without a name claim reads **Owner** | Comments outlive accounts; no email is shown in their place |
| Session times use the reader's locale, and over 200 sessions add "And N more" | The installation lists at most 200; Sign out everywhere still ends them all |
| Sign-out results and refusals are said in a status line; a refused Installation page is an alert | Every state says what happened |
| The report has no "Exported by … on …" line | The same selection gives the same bytes, so a pasted report can replace its earlier copy |
| Export references are `BD-` and 10 hex digits of the SHA-256 of the comment id, not 6 characters of the id | Ids are `c-` and a UUID, or any id an agent wrote; 40 bits keep a project's comments apart |
| A comment link's pulse ring is the pin's status colour (amber on a fixed comment), not blue | The app's pins are coloured by status; the approved choice is a ring in the pin's colour |
| A link to a comment the review lacks leaves the owner's comments panel closed | The case opens as it would without the comment; only a Viewer's link opens the panel |
| Where the clipboard is refused, Copy link shows the link selected in a read-only field in the status line, with × | The prototype ignored a refused clipboard; the link must still be copyable |
| The export's info dot and the rendered report's links are neutral, not blue | [Decision 012](../decisions/012-neutral-viewer-chrome.md): colour only for status |
| Export says "None of them were made on this revision." when only earlier comments are open, and a refused report as an alert in the preview | Every state says what is wrong; the prototype had neither |
| The checked import's summary counts cases and shots (and boards), not skins and viewports | The dry run reports those counts; skins and viewports show in Review once imported |
| The import dialog says "Checked at 11:02", not "Checked 2 minutes ago" | A clock time stays true while the dialog is open |
| The prefilled revision has seconds (`import-20261218T053007Z`) | It is the label the installation gives an import without one |
| The check's notes are plain sentences, without code formatting | They are the adapter's sentences as the API sends them |
| While checking, the primary button reads **Checking** and a line says the file is being sent; **Cancel** stops it | The prototype has no state between Check and its result |
| A Playwright import in progress is the existing row under **Uploads** ("Checking images and making thumbnails"), not a project row | The plan keeps the existing upload row; the project row appears once published |
| A .zip the reader refuses (damaged, links, odd paths) is said in the card's line, as before; only an archive that is neither kind opens **Cannot import this archive** | The reader's refusals were already shown there, for any upload |
| A field the installation would refuse is said in the dialog before anything is sent | Every state says what is wrong |
| The Keyboard shortcuts list uses the app's keys: `c` is New comment, `r` Request changes, `t` Comments; it adds Export comments (`e`), Zoom and size (`+ − 0`) and a Matrix group (Filters `/`, Magnifier `z`) | Every single-character key in the app can be turned off (WCAG 2.1.4); `r` keeps request changes (approved decision) |
| A new key must be a letter `a` to `z`; a non-letter says "Use a letter, a to z." | Letters have an Alt+Shift form by their place on every layout; digits and symbols are fixed keys |
| Show labels names the home icon **Projects**, not Home | Its accessible name is "All projects": the visible label must be part of it (WCAG 2.5.3) |
| Show labels also names the Matrix tools' Filters and Magnifier icons | They are icon controls in the same top area |
| The Help menu's Show labels is a menu checkbox drawn as a switch | A menu holds menu items only; the state is read out as checked |
| The point's coordinates are said by Review's status line (unseen); the hint by the point shows them | One polite live region says what happened in Review; the hint is not a second one |
| While placing, the comment text stays in the Tab order | Nothing is trapped: Tab leaves the point, and the point stays until Enter, Escape or the box closes |
| Near the image's right or bottom edge the hint sits left of or above the point | It stays on the screenshot |
| The comment box stays above the dock once a pin is placed, not beside the pin | It is where a pointer-placed pin's box already is, and it never covers the point |
| In Swipe, Diff and Both skins the box says "Pins go on Beside or Alone" instead of offering Place pin | Pins are placed in Beside and Alone only |
| An example's **Remove** sits beside the open arrow, as on every project row, not under its counts | The plan keeps the ordinary project row |
| The example's row reads "Revision … · imported …", not the bundle's counts | The ordinary project row; the counts are in Review |
| The first-run cards keep the app's headings and commands (**Push from a project**) | Only the sample card goes; the other cards are unchanged |

## Known defects

Found by comparing every built screen with its prototype state on 16 December 2026. None remain.
| The shortcut list gives `r` as request changes, not "Compare with a revision" | The app's existing meaning of `r` wins; Compare with stays reachable by Tab, Enter and ↓ |
