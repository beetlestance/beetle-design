# D4: break the design with content

Status: in progress, phase D4 ([roadmap](../roadmap.md)). Plan and prototype approved (24 Dec 2026).
Step 2 shipped in 0.24.0; next is step 3, sorting. Builds on the checks and the hidden check
frame of [D3](d3-live-checks.md).

## Outcome

For any screen, Beetle Design tries the content its fields allow (empty, very long, zero, many
rows) and shows where the design breaks, cut down to the smallest value that breaks it: "Task
title breaks the row from 34 characters; the schema allows 60." A person sorts each failure into
**bug**, **expected** or **can't happen**, once.

## What is tried

Only content keys the screen binds, one field at a time over the `ideal` profile, everything
else unchanged. Values are fixed lists, never random, so a run repeats exactly.

| Field in `content.schema.json` | Values |
| --- | --- |
| `string` | Empty; one character; the longest allowed as words, and as one unbroken word; accented, right-to-left, Chinese and emoji text |
| `string` with `enum` | Each value |
| `string` with `format` (`email`, `date`) | The shortest and longest valid value |
| `number`, `integer` | 0, negative, the minimum and maximum, a large value, many decimals; only what the limits allow |
| `boolean` | The other value |
| `array` | No rows, one row, the most allowed; then each field of one row as above |

Without a limit in the schema, long text is 200 characters and long lists are 100 rows, and the
failure says "no limit set". A schema keyword the list does not know is ignored and named.

## What counts as a failure

The page does not load, or a D3 layout or formatting check (overflow, clipping, overlap,
formatting) finds something that the unchanged page does not have, or the changed element, or what holds it,
no longer has space to a neighbour it had space to (a warning, "touches"). Accessibility, tones and
token drift do not depend on content length and are not repeated.

Each failure is shrunk: the shortest text or fewest rows that still fails, found by halving and
confirmed by a last run. Results are grouped by field, with one line for each way it breaks, the
smallest size first: "6 fits, 7 touches, 11 breaks". A failure names the element that shows the value
(changed), what broke, and what it touches, because these are often three different elements.

## Where it runs, and the load

In the reader's browser, in D3's hidden check frame, only when someone presses **Try content**
on a screen: one screen at a time, in one hidden page for the narrowest viewport and one for the
widest, in one skin. A field that only a menu or dialog shows is tried in the state that opens it. Progress is
shown and it can be stopped. The server does nothing and stores no results.

## Sorting a failure

| Choice | What happens |
| --- | --- |
| Bug | A comment pinned to the element, with the field, the value and the width; agents read it like any other |
| Expected | Hidden from later runs, listed under "Sorted" |
| Can't happen | The same, with the schema limit that would rule it out ("set `maxLength` to 33"). The schema is not changed; an agent can make the edit |

Reviewers, Admins and the Owner sort; Viewers read. A choice is stored in the project's review
state by screen, state, field, kind of value and element, with who and when. The failure
returns if a smaller value now breaks it, or the field's schema changed.

## Screens (prototype approved)

1. Findings, Design side: a **Content** group with **Try content** per screen, progress, and
   failures with their smallest value.
2. Review with a failure open: the live page showing that value, the element outlined, and the
   three choices in the Checks panel.
3. The sorted list, and undoing a choice.

The value is in the link, so a colleague sees the same broken page.

## Delivery, each step a release

1. Prototype the three screens and approve them (no release). Done.
2. Trying content, shrinking and the results in Findings and Review. Shipped in 0.24.0.
3. Sorting: storage, API, MCP reads, and Bug as a comment.

## Left out

Combinations of two fields; random values; mutating the implementation's screenshots; checking
fixtures against the schema.

## Questions

1. Should **Can't happen** change the schema itself? Proposed: no, only suggest it; designs are
   edited by agents (decision 006).
2. Should agents run this with nobody watching? Proposed: decide together with D3 step 5, which
   needs the same server browser.
