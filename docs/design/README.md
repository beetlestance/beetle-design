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
| No Swipe or Diff in the dock's comparison | Deferred to the backlog item "Board comparison"; to be planned |
| Narrow windows (under 760 px) follow the app's own layout | The prototype was drawn for desktop widths only |
| No Export, Import or Simulate agent links in All cases | Prototype-only helpers; review state lives in the installation (decision 014) |
| Matrix's toolbar starts with a **Filters** button | It closes and reopens the side panel, and opens it on a narrow window |
| Matrix's **Problems only** shows a chip for each kind of problem | Keeps the earlier filters reachable: findings, known issue, missing, not in case list, not scanned |
| Matrix's review chips can be combined; **Any** clears them | The link's filter model already allows several review states at once |
| Matrix's bundle counts are text, not buttons | Coverage and Findings are a tab or a key (`3`, `4`) away |

## Known defects (16 December 2026)

Found when the app was compared with the reference; each is fixed, not accepted.

- The path starts with the logo mark instead of the house icon (the mark belongs on Home).
- No theme button in the middle pill; **?** is text, not an icon; the current tab is grey,
  not filled.
- The Review dock uses text labels for viewports, comparison and Focus, and its controls
  are not grouped.
