---
title: Check a live design
description: See accessibility, formatting, token and layout problems on a design's live pages, outlined on the element.
sidebar:
  order: 3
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
| Token drift | A colour, font size, radius, spacing, motion speed or easing that is not one of the design's tokens |
| Reduced motion | Something that still slides, scales, turns or scrolls smoothly when a person has asked their computer for less motion. Fades and colour changes are fine |
| Overflow | A page that scrolls sideways, or a list that scrolls both ways |
| Clipping | Text that is cut off, without an ellipsis to say that there is more, or that spills out of its button, card or field |
| Overlap | Text or a button that lies over another by accident, not because it is positioned there |

No finding stops you from approving, and no findings does not mean the page is accessible: a
program finds only some problems.

## Components

A design is easy to restyle when its structure lives in components: a row, card or table is a component with named
places, such as icon, title, description and action. Rows come from the content with `data-each`, and a screen holds
layout, component uses and data. Checks reads the files and warns of:

| Warning | When |
| --- | --- |
| A component nothing uses | No screen places it |
| A copy of a component's markup | The same elements, classes and order as a component, written by hand |
| Controls written by hand | A button, field, checkbox, tab or menu item a screen writes itself, also into a component's slot |
| Rows written out one by one | List or table rows of the same make, side by side |
| The same block again | Three elements or more, in three places or more |

These are warnings: none stops an approval, and a design need not have none. A picture marked `data-piece` is not read,
unless it uses a component or holds a control.

## The whole design

**Checks**, the tab beside Review and Matrix (`3`), is one list of what is wrong.

- **Screens**, on the left, stand worst first with their counts. Those with nothing found are folded
  into one line. Choose a screen to see only its problems.
- **Problems**, in the middle, are listed once each, however many states, themes and sizes they are
  in, and say where. **Broken** is a page that does not load or content Break UI broke badly,
  **Error** a check's error, and **Warning** everything less, what Break UI calls Ugly and Fragile
  included. Choose a severity above the list to see only that one.
- **The chosen problem**, on the right, shows the page with the part marked. Choose one of the places
  under the picture, and **Open in Review** shows the same thing on the live page.

It checks every combination while it is open: the layout at each viewport, and the colours in
each skin.

## Styles in use

**Styles in use**, first at the left of Checks, shows what the design's screens really use: colours as text,
background and border, font sizes, families, weights and line heights, spacing, radius, shadows and the widths the
styles react to. Each value has the number of elements that have it, and a dashed circle means that no token gives
it. Choose a value to see the screens and states that use it, and choose a state to open it in Review.

It is read while Checks runs, from the widest size of each state, so the counts say "so far" until the run ends.
Colours and shadows are those of your theme, where the design has one; the link's theme comes first. A state
checked before in Review is drawn once more, to be read.

Checks also warns, once for the design, of:

| Warning | When |
| --- | --- |
| Near twins | Two text, background or border colours that a person cannot tell apart in some theme, and at least one is no token |
| A font that is not one of the fonts | Text set in a font none of the design's font tokens names |
| A style without effect | `top`, `right`, `bottom` or `left` on an element that is not positioned |

## Break UI

A design is drawn with content that fits. Break UI fills a live screen with believable worst-case content, looks at it
in several conditions, and says what broke, why, and how to fix it. The idea and most of the values come from Emil
Kowalski's [break-ui skill](https://aiforui.dev/skills/break-ui) (MIT).

### Look at the content

**Content**, at the left in Review, lists the design's own contents and, under **Break UI**, four more and three
conditions. Choose one to look at it; nothing is run.

| Content | Shows |
| --- | --- |
| **Worst case** | Long, missing and one-letter values |
| **Empty** | Lists with nothing in them |
| **One** | One item, every count at 1 |
| **Many** | 1,000 rows, or the list's `maxItems` if that is lower |

The interface's own words, such as menu entries and buttons, stay as they are: only data changes.

### Break it

**Break it** checks one screen, from Review's Findings tab. **Break all**, at the top of the list in
Checks, checks every screen, and what breaks joins the list. **Stop** stops it, and **Break again** runs it once more. All fields are filled at once, a few times over with different values.
The field behind a break is then tried alone, and its text is shortened until the longest that fits is known.

It looks at each screen in these conditions:

- every size of the design
- 320 px
- text at 200 %, at every size: the text itself is twice as large, not the whole page
- right to left, at every size, when `design.json` says `"rtl": true`

To look at a live screen in one of them yourself, open the width beside the size buttons and choose under **Look at
it**: **As picked**, **320 px wide**, **Text at 200 %** or, for a design that supports it, **Right to left**.

### What broke

Findings are listed worst first, and numbered on the picture. Every finding that shows in what is on the board, with
that content, at that size and condition, is marked; the open one is larger. One that shows only elsewhere is not
marked there: its line says where it shows. Open a finding at any size it lists and the page there has a value seen
to break at that size.

After a run, **Worst case** at each size also has in it what broke there, as much as fits on one page, and a line says
how many of the findings listed for that size are marked. A translation, or a second value for a field a screen has
only one of, cannot be on the same page: open the finding to see it. A word broken in the middle because its box is too narrow is a finding
too.

| Level | Means |
| --- | --- |
| **Broken** | Something cannot be read or reached, or the page scrolls sideways |
| **Ugly** | It can be read, but is clearly wrong |
| **Fragile** | Fine now, and one step from breaking |

Choose a finding to read it:

| Line | Says |
| --- | --- |
| **Value** | The value that did it |
| **What happens** | What you see on the screen |
| **Where** | The sizes and conditions it shows in. A condition that shows at some sizes only names them, such as text at 200 % (phone) |
| **From** | How long the value is when it breaks, and how much fits |
| **Cause** | Why the page does that |
| **Fix** | The CSS that fixes it, with **Copy** |

A fix is applied to a hidden copy of the page and checked before it is shown. When no known fix works, the finding gives
the cause and says that no simple fix was found. A break that shows only next to other long content says so. A
translated label, longer than the design's own word, is tried too: what only that breaks is Fragile and says "if this is
translated".

### Answer a finding

Under **What is this?**:

- **Bug**: the design should hold this value. A comment is added with the value, the cause and the fix, pinned to what
  broke. People and agents work on it like any other comment.
- **Expected**: the page may look like this.
- **Can't happen**: the product never sends this value. It needs a limit that says so, such as `maxLength 30`; the schema
  is not changed for you, but an agent can do it.

The finding leaves the list for everyone. **Checks** keeps the answers under **Sorted**, below its list, with who answered and **Undo**.
An answer holds while the same problem appears at the same length or longer. It comes back when a shorter value breaks
the page, when the field's schema changes, or when a bug's comment is resolved and the page still breaks. Problems that
Break UI finds for the first time are asked about once. Viewers can read the answers but not give them.

### What held up

**What held up** lists the fields that were tried and did not break: how many values were tried, up to what length, and
what the schema allows. When nothing broke, the panel says what was tried.

### Remembered results

Results are kept in your browser, for each screen, so a new version shows them at once for the screens that did not
change. A screen is checked again when its page, a component on it, its content or schema, the tokens or a style that
can apply to it changes, or when Beetle Design's own checks change. **Checks** remembers its results the same way.

### What the content comes from

What is tried follows `content.schema.json`. Each field has a kind, such as a person's name, an email or a count,
guessed from its name and schema; `x-kind` sets it where the guess is wrong. A field with a fixed list of values only
gets those, and `maxLength`, `maxItems` and the other limits are kept to. A text or list with no limit is a finding of
its own. Say what is required, and set the limits your product really has.

### What it does not cover

- Only content the screens bind from the schema: words written straight into the markup are not changed.
- No images or pictures. Switches, symbols and initials stay as they are.
- A list inside a list's row keeps its own rows.
- Screenshots cannot be filled with other content.
- A fix is CSS for the design's markup. Your product's code may need the same idea in another place, and formats,
  plurals and initials are for that code: [Hand off](/guides/design-implementation/#hand-a-version-to-whoever-builds-it)
  lists them as notes for the builder.

## What changed between two versions

Open the version picker in Review and choose **Compare** at its foot, such as **Compare v3 with v2**: the version on
view and the one before it. Both are drawn live, side by side, with two lists:

- **Looks different**: what the two pages on view draw differently, such as "8 px taller" or
  "background #5bb89a → #4f8cff". One edited line of CSS shows here on every element it reaches.
  Change the skin or viewport to compare there.
- **Changed in the files**: the elements, tokens and files that were edited.

Press `j` and `k` to go through both lists; the element is outlined in both pages.

A component, or a sheet of them, has the same **Changes** tab with **Looks different** alone. On a
sheet each line stands under its component, and choosing one scrolls to it.

## Where it runs

The checks, and Break UI, run in your browser and nothing is sent to the server, so the result is yours alone:
another browser, or a system with other fonts, can lay a page out differently. The page names your browser and
system beside the result, and a comment or an answer keeps the ones it was seen in, so you can tell why
someone else sees something different. When a page could not be checked,
the screen says so and offers **Check again**.
