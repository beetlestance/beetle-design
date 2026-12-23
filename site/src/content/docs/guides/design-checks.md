---
title: Check a live design
description: See accessibility, formatting, token and layout problems on a design's live pages, outlined on the element.
sidebar:
  order: 9
---

A design is HTML and CSS that Beetle Design draws live. While you look at it, your browser checks the
page as it is drawn. **Sample: Mossy design** on Home has a few findings to try this on. (For
screenshots, see [coverage and findings](/guides/coverage-findings/); to hold screenshots against the
design, [compare a design with what was built](/guides/design-implementation/).)

## In Review

Press `h`, or the **Checks** button beside the comments, whose number is how many problems the page
on view has. Each one is outlined on the page: red for an error, yellow for a warning, blue for a
notice. Choose one to scroll to its element and see what was measured, the rule and the file. The
link keeps your choice, so you can send it to someone.

Changing the state, skin, viewport or content checks again.

## What is checked

| Check | Finds |
| --- | --- |
| Accessibility | WCAG 2.2 A and AA problems that a program can find, such as low contrast or a button without a name |
| Formatting | Text a program left behind: `NaN`, `undefined`, `null`, `Invalid Date`, `{{name}}` |
| Status tones | An element marked `data-tone="warning"` that does not use the colours `color.warning` |
| Token drift | A colour, font size, radius or spacing that is not one of the design's tokens |
| Overflow | A page that scrolls sideways, or a list that scrolls both ways |
| Clipping | Text that is cut off, without an ellipsis to say that there is more |
| Overlap | Text or a button that lies over another by accident, not because it is positioned there |

No finding stops you from approving, and no findings does not mean the page is accessible: a
program finds only some problems.

## The whole design

- **Findings** (`3`) lists every problem in the version, worst first in each check, and says in which
  content, skins and viewports it was seen. Click a line to open it in Review.
- **Coverage** (`4`) shows each state with each kind of content: how many errors and other findings
  it has, or that it does not load, with the reason.

Both check every combination while they are open: the layout at each viewport, and the colours in
each skin.

## What changed between two versions

Open the version picker in Review and choose **Compare with** under an earlier version. Both are
drawn live, side by side, with two lists:

- **Changed in the files**: the elements, tokens and files that were edited.
- **Looks different**: what the two pages on view draw differently, such as "8 px taller" or
  "background #5bb89a → #4f8cff". One edited line of CSS shows here on every element it reaches.
  Change the skin or viewport to compare there.

Press `j` and `k` to go through both lists; the element is outlined in both pages.

## Where it runs

The checks run in your browser and nothing is sent to the server, so the result is yours alone:
another browser or missing font can lay a page out differently. When a page could not be checked,
the screen says so and offers **Check again**.
