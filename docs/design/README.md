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

## Intended differences

| Difference | Reason |
| --- | --- |
| Changed regions are outlined on After only, not on Before too | Comments and pins act on After; Swipe at 1:1 on a region shows Before there |
| **Compare with…** is text in the path, and no single key opens it | Keys `r` (request changes) and `b` (comparison) were taken; Tab, Enter and ↓ reach it |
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

## Known defects

None.

The differences found on 16 December 2026 (path, theme button, guide icon, filled tab, the
Review dock and loop, the Matrix filters, tools and counts, Home's project rows) are fixed.
