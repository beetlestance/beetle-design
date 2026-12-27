---
title: Compare revisions
description: See what changed between two revisions of a project, in Review and in Matrix.
sidebar:
  order: 5
---

This page compares screenshots. For two versions of a live design, see
[what changed between two versions](/guides/design-checks/#what-changed-between-two-versions).

Every push or upload adds a revision to its project. To see what changed, compare the
revision you are reviewing (**After**) with an earlier one (**Before**). Comments, pins and
decisions always belong to After.

## Pick a revision

Revisions are named v1, v2, … in the order they were uploaded. Open the version in the path to see each with its commit or label, the design version it was built from and
its date, to open an older one, or to choose **Compare v2 with v1**. While you compare, the path also
reads "vs v1": open it to pick another revision or to choose **Stop comparing**.

The link names both revisions by id, so a reload, Back and Forward, a pasted link or a new
upload keep the same pair. With the keyboard: Tab to the button, `Enter` or `↓` to open it,
`↑` `↓` `Home` `End` to move, `Enter` to pick and `Escape` to close.

A version whose pictures were [cleared](/guides/installation/#old-screenshots) cannot be
compared; the page says when they were cleared.

## In Review

The comments panel stays open, so you can read, comment and **Approve** After while comparing; its
close button or `t` closes it. The stage shows Before and After at one
scale, side by side on a desktop and one above the other in a narrower window, captioned "Before" and "After"
with their revisions, and with their sizes when the two differ. The path names Before
("vs …") and the dock the viewport, so nothing repeats them. The pressed icon in the dock stops
comparing. After's caption says what happened to this capture:

- **Changed**, with how many regions differ, outlined and numbered on After. Click a number
  to look at that region in Swipe at actual size. It may also say **most of the image
  differs** or **no visible difference** (same pixels, different file). If the regions
  could not be found, a sentence under the pictures says why.
  When the sizes differ it gives both, for example **1440 × 1246 → 1440 × 1500** (Beside
  puts them on the captions instead).
- **Unchanged**: the same file in both revisions.
- **Added**: **no Before capture** of this case in this skin and viewport.
- **Removed**: **no After capture**; only Before has it. Comments and decisions are off,
  because they belong to After. **Open previous capture** opens it in Before itself.
- **Ambiguous**: for example **2 captures in Before, 1 in After**; they cannot be paired, so
  choose which one to look at.

`j` and `k` move through cases as usual. The comparison group in the dock changes how the
pair is shown; `b` steps through it:

| Choice | Shows |
| --- | --- |
| Beside | Before and After side by side (the default) |
| Alone | After only, with the outlines |
| Swipe | One image, Before left of a handle and After right of it. Drag it, or focus it and press `←` `→` (5% a step), `Home`, `End` |
| Both skins | After in each skin |
| Difference | After dimmed, the pixels that differ lit amber |

Swipe and Difference need both captures, so they are off for added, removed and ambiguous
captures; the hover label says why. Alone, Swipe and Difference do not name a side in a caption: the dock names
the mode and Swipe's handle says which side is Before. When the sizes differ, both are
aligned at the top and the area only one image has is hatched and named, for example
"Only in After: rows 1246–1500". Both skins captions each panel with its skin. Pinch, or
scroll with `Ctrl` or `⌘` held, to zoom both panels together. Pins are placed in Beside and
Alone. Without comparing, Swipe and Difference compare the screenshot with its board.

If the link names a revision that is not in this project, or the comparison cannot be
loaded, the stage says so and offers **Compare with** the previous revision, **Retry** or
**Stop comparing**.

## In Matrix

**Changed since** under **Revisions** in the filter panel shows only the cases with a
changed, added or ambiguous capture. Turned on with no Before picked, it compares with the
previous revision. Changed and added tiles get a coloured ring and a flag; unchanged tiles
in those rows are dimmed. Captures only Before has are outlined, in their own section at
the end, under "Only in the earlier revision". The change counts come first in the toolbar's counts. Click a tile to open it in
Review, comparing.
