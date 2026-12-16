---
title: See every case in Matrix
description: Look at all cases at once as thumbnails, and open any shot in Review.
sidebar:
  order: 7
---

**Matrix** shows a whole revision at once. Open it with the **Matrix** tab at the top,
or press `2` in Review. The link ends in `?view=matrix`, so a reload or a pasted link
opens Matrix again.

## What you see

- **Rows** are cases, grouped by section. A case with variants has one row per variant.
  The left column names the case and its problems: findings, known issue, not in the
  case list, and missing shots.
- **Columns** are each skin at each viewport. A tile keeps its viewport's shape; long
  pages are cropped from the top.
- **Tiles** are thumbnails. A number in the corner counts the shot's findings. A small
  ring means the shot was **not scanned**, which is not the same as clean. A tile
  outlined and marked **missing** is a shot the case list expected but nobody
  captured. A plain outline means there is no shot and none was expected.

- **More viewports.** A viewport with shots for fewer than 5% of the cases shown does
  not take a full column. It folds into a **more viewports** button after the last
  column; press it to add those columns at the end, and again to fold them. Open
  viewports are part of the link (`more=1`), so a reload or a pasted link keeps them
  open; a fresh visit starts folded.

Only the rows and columns on screen are drawn, so a revision with 20,000 shots scrolls
as smoothly as a small one, with or without filters.

## Filter and search

Press **Filters** in the dock, or `/`, to open the filter card on the left. Type in
the search box to find cases by title, id, note or board; every word must match. Tick
boxes to show only:

- **Problems**: cases with findings, missing shots or shots not scanned.
- **Review**: cases with open comments, approved, with changes requested, or not
  reviewed yet.
- **Skin** and **Viewport**: these choose the columns. Problems are counted only in the
  columns you chose.
- **Section**: cases in those sections.

Boxes in one group add to each other (findings *or* missing); groups narrow each other
(findings *and* not reviewed). The number beside each box says how many cases it would
show with your other choices; for skins and viewports, how many shots. The **Filters**
button counts the filters you set, and the top-left corner says "12 of 2,500 cases".

Filters are part of the link, so a reload keeps them and a pasted link shows the same
cases. **Clear** removes them all. `Escape` closes the card. If the focused tile is
filtered out, focus moves to the nearest tile still shown.

## Size

**Fit**, the default, sizes the thumbnails so the columns fill the window's width, but
never so tall that a row takes more than about a third of the window. `-` and `=` (or the
− and + buttons) step smaller or larger from the size on screen. **Crop** fills each tile
from the top; **Whole** shows the whole page. Your choices are remembered in this browser.

## Magnifier

Hold `⌥` (Option, or Alt) over a tile to see the shot at actual size beside it; move the
pointer to look around, and let go to close. With the keyboard, press `z` to magnify the
focused tile; it follows as you move with the arrows. Press `z` again or `Escape` to
close it. The magnifier never covers the tile you are reading, and clicks pass through it.

## Open a shot

Click a tile, or move to it and press `Enter`, to open that case and shot in Review.
See [Review cases](/guides/review-cases/) for that screen. Press `2` in Review to come back: Matrix starts on the shot you just looked at, with your filters.

## Keys

| Key | Does |
| --- | --- |
| `↑` `↓` `←` `→` | Move between tiles |
| `Home` / `End` | First / last tile of the row |
| `Ctrl` + `Home` / `End` | First / last tile of the matrix |
| `Page Up` / `Page Down` | Up / down one screen |
| `Enter` or `Space` | Open the tile in Review |
| `/` | Open the filters, in the search box |
| `-` / `=` | Smaller / larger thumbnails |
| `z` | Magnifier on the focused tile, on or off |
| hold `⌥` | Magnifier on the tile under the pointer |
| `Escape` | Close the magnifier or the filters |
| `g` | Next surround: dark, mid grey, light |
| `1` | Back to Review |
| `3` / `4` | [Coverage / Findings](/guides/coverage-findings/) |
| `?` | The guide, from the screens step; also the help button beside the screens |
