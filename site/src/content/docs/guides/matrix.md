---
title: See every case in Matrix
description: Look at all cases at once as thumbnails, and open any shot in Review.
sidebar:
  order: 2
---

**Matrix** shows a whole revision at once. A live design has one too, described
[below](#matrix-of-a-live-design). Open it with the **Matrix** tab at the top,
or press `2` in Review. The link ends in `?view=matrix`, so a reload or a pasted link
opens Matrix again.

## What you see

- **Rows** are cases, grouped by section. A case with variants has one row per variant.
  The left column names the case and its problems: findings, changed in this run, known
  issue, not captured, not in the case list, and missing shots.
- **Columns** are each skin at each viewport. A tile keeps its viewport's shape; long
  pages are cropped from the top.
- **Tiles** are thumbnails. A number in the corner counts the shot's findings. A small
  ring means the shot was **not scanned**, which is not the same as clean. A tile
  outlined and marked **missing** is a shot the case list expected but nobody
  captured; without a case list, **missing · Scarab has it** marks a skin lacking a shot
  another skin has. **changed in run** flags a shot whose comparison failed in its run,
  and **not captured** fills the row of a case marked `test.fixme`. A plain outline means
  there is no shot and none was expected.

- **More viewports.** A viewport with shots for fewer than 5% of the cases shown does
  not take a full column. It folds into the **More viewports** button in the toolbar,
  which names those viewports; press it to add their columns at the end, and again to
  fold them. Open viewports are part of the link (`more=1`), so a reload or a pasted
  link keeps them open; a fresh visit starts folded.
- **The toolbar** across the top holds the size, the magnifier, more viewports and the
  surround, then the revision's counts: cases, shots, changed in run, missing shots,
  not captured, known issues, cases not in the case list, shots scanned out of all
  shots, and findings. A count the bundle cannot have is left out: a run has no known
  issues or unlisted cases unless it says so, and a case list has no run. The problem
  counts and the scanned count are links to [Checks](/guides/coverage-findings/).

Only the rows and columns on screen are drawn, so a revision with 20,000 shots scrolls
as smoothly as a small one, with or without filters.

## Filter and search

The filter panel is on the left. On a wide window it is always open. On a narrow window
it opens over the grid when you need it, with the **Filters** button at the start of the
toolbar. `/` puts you in the search box, opening the panel if it is closed.

- **Search** finds cases by title, id, section, note or board; every word must match.
- **Show**: **All cases**, or **Problems only**: cases with any problem the left column
  names. Problems only also shows a chip for each kind the revision has (findings,
  changed in this run, known issues, not captured, missing shots, not in case list, not
  scanned), with how many cases it would show; choose some to see only those kinds.
- **Review**: **Any**, or one of: not decided, approved, with changes requested, fixed
  and waiting for you, or with open comments. Choosing one replaces the last; **Any** clears it.
- **Skins** and **Viewports** choose the columns; all are on at first. Press one to turn
  it off and again to turn it back on; the last one stays on. Problems are counted only
  in the columns shown.
- **Revisions**: **Changed since** keeps only the cases with a change since an earlier
  revision; see [Compare revisions](/guides/compare-revisions/#in-matrix).
- **Sections** (**Spec files** for a bundle without a case list, such as a Playwright
  run) lists the sections shown with their number of cases. Choose one to jump
  the grid to it; focus moves to its first case.

Kinds of problem add to each other (findings *or* missing); groups narrow each other
(findings *and* not decided). The top-left corner of the grid says "12 of 2,500 cases".

Filters are part of the link, so a reload keeps them and a pasted link shows the same
cases. To see everything again, choose **All cases** and **Any**, and turn every skin and
viewport back on. `Escape` in the panel returns you to the grid; on a narrow window it
also closes the panel. If the focused tile is filtered out, focus moves to the nearest tile still
shown.

## Size

**Fit**, the default, sizes the thumbnails so the columns fill the window's width, but
never so tall that a row takes more than about a third of the window. `-` and `=` (or the
− and + buttons) step smaller or larger from the size on screen; so does a pinch on a
trackpad, or scrolling with `Ctrl` or `⌘` held, one size at a time. **Crop** fills each tile
from the top; **Whole** shows the whole page. Your choices are remembered in this browser.

## Magnifier

Hold `⌥` (Option, or Alt) over a tile to see the shot at actual size beside it; move the
pointer to look around, and let go to close. With the keyboard, press `z` to magnify the
focused tile; it follows as you move with the arrows. Press `z` again or `Escape` to
close it. The magnifier button in the toolbar turns it on until you press it again: it
shows the tile under the pointer, or the focused tile. The magnifier never covers the tile you are reading, and clicks pass through it.

## Open a shot

Click a tile, or move to it and press `Enter`, to open that case and shot in Review.
See [Review cases](/guides/review-cases/) for that screen. Press `2` in Review to come back: Matrix starts on the shot you just looked at, with your filters.

## Matrix of a live design

A design's Matrix is where it opens. It has a section for each screen with a row for each state,
and a column for each theme and size, all drawn live for one choice of content. **Crop** or
**Whole** sets how a page sits in its cell, and `z` shows one cell at its own size. Select a cell
to open it in Review. The panel on the left filters by screen, theme, size, content, review
status and problems. Each row shows its review status, open comments, whether the state does not
load and, once [checked](/guides/design-checks/) in this browser, what was found.

## Keys

| Key | Does |
| --- | --- |
| `↑` `↓` `←` `→` | Move between tiles |
| `Home` / `End` | First / last tile of the row |
| `Ctrl` + `Home` / `End` | First / last tile of the matrix |
| `Page Up` / `Page Down` | Up / down one screen |
| `Enter` or `Space` | Open the tile in Review |
| `/` | The filter panel's search box, opening the panel if needed |
| `-` / `=` | Smaller / larger thumbnails |
| `z` | Magnifier on the focused tile, on or off |
| hold `⌥` | Magnifier on the tile under the pointer |
| `Escape` | Close the magnifier; in the filter panel, back to the grid |
| `g` | Next surround: dark, mid grey, light |
| `1` | Back to Review |
| `3` | [Checks](/guides/coverage-findings/) |
| `?` | The guide, from the screens step; also the help button beside the screens |
