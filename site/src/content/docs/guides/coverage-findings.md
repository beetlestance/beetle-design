---
title: Check screenshots
description: See what is missing from a revision and what the scans found, in one table, and open any of it in Review.
sidebar:
  order: 8
---

**Checks** sits beside Review and Matrix. Open it with its tab at the top, or press `3`. The link
ends in `?view=checks`, so a reload or a pasted link opens the same view. Links made before, to
Findings or Coverage, open Checks.

## The table

There is one row for each state, grouped by screen, and one column for each theme and size. Each
cell says what is there:

| Cell | Means |
| --- | --- |
| errors, warnings, notices | What the scan found. Critical and serious findings are errors, moderate ones warnings, minor ones notices |
| nothing found | Scanned, with no finding |
| not scanned | A screenshot with no scan record. It is never counted as clean |
| missing | The case list expects a screenshot here and there is none, or the design has this state and nothing was captured for it |
| not captured | The case is marked `test.fixme` |

The totals above the table are also filters: choose **missing**, say, to see only the rows that
have one. **All** shows everything again.

Click a cell to open what it found, directly under its row. Each finding says its rule, its
message, the element, and whether it is outlined on the screenshot. **Open in Review** goes to
that screenshot. Click the cell again, or press `Escape`, to close it.

## Under the table

What has no place in a cell is listed below: screenshots whose comparison failed in the run,
known issues, screenshots that are not in the case list, listed cases with no design board and,
in a project with a design, screenshots of states the design does not have. A list with nothing
in it is not shown.

A screenshot's findings are also in Review, under **Findings** in the right panel (`h`).

## Keys

| Key | Does |
| --- | --- |
| `Tab` | Move between cells |
| `Enter` | Open or close the cell |
| `Escape` | Close what is open |
| `1` to `3` | Review, Matrix, Checks |
| `?` | The guide, from the screens step |
