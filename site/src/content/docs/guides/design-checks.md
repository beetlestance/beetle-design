---
title: Check a live design
description: See accessibility, formatting, token and layout problems on a design's live pages, outlined on the element.
sidebar:
  order: 9
---

A design is HTML and CSS that Beetle Design draws live. While you look at it, your browser checks the
page as it is drawn. **Sample: Mossy design** on Home has a few findings to try this on. (For
screenshots, see [check screenshots](/guides/coverage-findings/); to hold screenshots against the
design, [compare a design with what was built](/guides/design-implementation/).)

## In Review

Press `h`, or the **Findings** button beside the comments, whose number is how many problems the page
on view has. It is the second tab of the right panel. Each one is outlined on the page: red for an error, yellow for a warning, blue for a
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
| Clipping | Text that is cut off, without an ellipsis to say that there is more, or that spills out of its button, card or field |
| Overlap | Text or a button that lies over another by accident, not because it is positioned there |

No finding stops you from approving, and no findings does not mean the page is accessible: a
program finds only some problems.

## The whole design

**Checks**, the tab beside Review and Matrix (`3`), shows every state in one table: a row per
state, and a column per theme and size. Each cell says how many errors, warnings and notices it
has, "nothing found", or "does not load". The totals above the table filter it.

Click a cell to read its findings under its row, and click it again or press `Escape` to close
it. **Open in Review** shows the same thing on the live page. A state the screen also claims with
empty or extreme content has a row for each.

It checks every combination while it is open: the layout at each viewport, and the colours in
each skin.

## Break it with content

A design is drawn with content that fits. **Try content**, under the table in Checks or in Review's
Findings tab, shows what happens when it does not. In Checks, **Try all screens** does it for every screen,
two at once, and lists the worst first; the results stay in your browser until the design changes. For each screen, it gives one field at a time what
`content.schema.json` allows: nothing, one letter, the longest text, one long word, accented letters,
right-to-left text, Chinese, emoji, no rows, many rows. It does this at the narrowest and the widest
viewport and finds the smallest value that breaks the page.

What breaks is listed by field:

**inbox.count**, whose schema allows 16 characters:

- From 7 characters: leaves no space beside the next button.
- From 11 characters in one word: pushes a button off the page, which now scrolls sideways.

Choose a line to see that value on the live page. Three marks say what happened, because the field you
changed is often not what breaks:

- **changed** (dashed): the element that shows the value
- **breaks** (red or yellow): what went wrong because of it
- **touches** (yellow): what has no space left beside it

Use the switch, such as **6 fits**, **7 touches**, **11 breaks**, to step between sizes. The link keeps the
value, so a colleague sees the same page.

### Sort what breaks

Under each break, say what it is:

- **Bug**: the design should hold this value. A comment is written for you, pinned to what broke, with the
  field, the size and the viewport; change it if you like, then add it. People and agents work on it like any
  other comment.
- **Expected**: the page may look like this.
- **Can't happen**: the product never sends this value. The answer names the limit that would say so, such as
  `maxLength 12`; the schema is not changed for you, but an agent can do it.

The break leaves the list for everyone and the next one is shown. **Checks** keeps them under **Sorted**, with
who answered and **Undo**. One comes back by itself when a smaller value breaks the page, when the field's schema
changes, or when a bug's comment is resolved and the page still breaks. Viewers can read the answers but not sort.

### Limits

When the schema sets no limit, text is tried up to 200 characters and lists up to 100 rows. If real
content is never that long, add `maxLength` or `maxItems` to the schema, and longer values are no longer
tried.

It starts only when you press it, takes a few seconds a screen, and can be stopped.

## What changed between two versions

Open the version picker in Review and choose **Compare with** under an earlier version. Both are
drawn live, side by side, with two lists:

- **Changed in the files**: the elements, tokens and files that were edited.
- **Looks different**: what the two pages on view draw differently, such as "8 px taller" or
  "background #5bb89a → #4f8cff". One edited line of CSS shows here on every element it reaches.
  Change the skin or viewport to compare there.

Press `j` and `k` to go through both lists; the element is outlined in both pages.

## Where it runs

The checks, and trying content, run in your browser and nothing is sent to the server, so the result is yours alone:
another browser, or a system with other fonts, can lay a page out differently. The page names your browser and
system beside the result, and a comment or a sorted break keeps the ones it was seen in, so you can tell why
someone else sees something different. When a page could not be checked,
the screen says so and offers **Check again**.
