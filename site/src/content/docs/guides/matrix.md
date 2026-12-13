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

Only the rows and columns on screen are drawn, so a revision with 20,000 shots scrolls
as smoothly as a small one.

## Open a shot

Click a tile, or move to it and press `Enter`, to open that case and shot in Review.
See [Review cases](/guides/review-cases/) for that screen. Press `2` in Review to come back: Matrix starts on the shot you just looked at.

## Keys

| Key | Does |
| --- | --- |
| `↑` `↓` `←` `→` | Move between tiles |
| `Home` / `End` | First / last tile of the row |
| `Ctrl` + `Home` / `End` | First / last tile of the matrix |
| `Page Up` / `Page Down` | Up / down one screen |
| `Enter` or `Space` | Open the tile in Review |
| `-` / `=` | Smaller / larger thumbnails |
| `g` | Next surround: dark, mid grey, light |
| `1` | Back to Review |
| `3` / `4` | [Coverage / Findings](/guides/coverage-findings/) |

The dock at the bottom sets the thumbnail size (small, medium, large), the framing
(**Crop** fills each tile from the top, **Whole** shows the whole page) and the
surround. Your choices are remembered in this browser.

Filters, search and the magnifier are not built yet.
