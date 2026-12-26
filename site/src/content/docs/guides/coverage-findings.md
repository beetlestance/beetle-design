---
title: Check screenshots
description: See what the scans found and what is missing from a revision, in one list, and open any of it in Review.
sidebar:
  order: 4
---

**Checks** sits beside Review and Matrix. Open it with its tab at the top, or press `3`. The link
ends in `?view=checks`, so a reload or a pasted link opens the same view. Links made before, to
Findings or Coverage, open Checks.

## The list

Three panels:

- **Screens** stand worst first, with their counts. Those with nothing found are folded into one
  line. Choose a screen to see only its problems.
- **Problems** are listed once each, however many states, themes and sizes they are in, and say
  where.
- **The chosen problem** shows the screenshot with the part marked. Choose one of its places under
  the picture, and **Open in Review** goes to that screenshot.

| Severity | Means |
| --- | --- |
| **Broken** | The case list expects a screenshot and there is none, or the design has this state and nothing was captured for it |
| **Error** | A critical or serious finding of the scan |
| **Warning** | A moderate or minor finding of the scan |

The severities above the list are also filters. A screenshot with no scan record is **not
scanned**: it is never counted as clean, and its screen is not folded away.

## Under the list

What is not a problem is folded below the list: screenshots not scanned, screenshots whose
comparison failed in the run, cases marked `test.fixme` (not captured), known issues, screenshots
that are not in the case list, listed cases with no design board and, in a project with a design,
states that are not implemented and screenshots of states the design does not have. A fold with
nothing in it is not shown.

A screenshot's findings are also in Review, under **Findings** in the right panel (`h`).

## Keys

| Key | Does |
| --- | --- |
| `Tab` | Move between screens, filters and problems |
| `Enter` | Choose one |
| `1` to `3` | Review, Matrix, Checks |
| `?` | The guide, from the screens step |
