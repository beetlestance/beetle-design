# D3: checks on the live page

Status: proposed (24 Dec 2026), phase D3 ([roadmap](../roadmap.md)). Needs approval, then an
approved prototype of the screens (decision 001). Replaces the first proposal, which drew every
combination on the server and stored images.

## Outcome

A reviewer sees what is wrong with a design on the live page itself: accessibility, layout,
formatting, status tones and token drift, each outlined on the element. Compare names the
elements that look different between two versions. Designs stay live HTML everywhere: no
screenshots are taken or stored, and steps 1 to 4 add no service. Findings inform; they never
block naming or approving.

## Two kinds of thing to review

| | What it is | How it is shown |
| --- | --- | --- |
| Design | HTML and CSS inside Beetle Design | Always live; never a screenshot |
| Implementation | A built product, running somewhere else | Screenshots its team or CI uploads |

An implementation may have a design to be held against, or none: then its screenshots are
reviewed on their own, as screenshot projects are today.

## Where the checks run

- One checks module runs inside the sandboxed frame, on the rendered page, through its DOM and
  computed styles, never the source. The same module serves a later runner (step 5).
- It is a second frame page (`/frame/check.html`), its script inline and admitted by hash like the
  live frame's, so axe-core (about 640 KB) loads only when checks run. The sandbox and "requests
  nothing" stay.
- Results live in the page's memory, as Coverage's do today; nothing is sent to the server. They
  are labelled "checked in this browser": layout can differ between browsers and fonts.
  Decision 007 ("a pinned browser") is amended to say so.

## Checks

A finding names its rule, severity (error, warning, notice), combination, the element's
`data-id` and file, its box and a plain sentence.

| Check | What it measures on the rendered page |
| --- | --- |
| Accessibility | axe-core (pinned), WCAG 2.2 A and AA rules, contrast included |
| Formatting | Visible text with `NaN`, `undefined`, `null`, `[object Object]`, `Infinity`, `Invalid Date` or an unfilled `{{…}}` |
| Status tones | An element marked with a tone (`data-tone`) uses colours that are not that tone's tokens |
| Token drift | A computed colour, font size, radius or spacing that no token of the active skin produces |
| Overflow | The page scrolls sideways, or an element extends past its scrolling ancestor |
| Clipping | Text cut without an ellipsis the style asks for |
| Overlap | Text or controls intersect when neither is positioned to overlay the other |

The frame already refuses every request a design makes, so there is no network check.

## What is checked, and the load

- Review checks the combination on view, once it is drawn and again when it changes.
- Coverage checks every claimed screen × state × profile, one hidden frame at a time, when a
  reader opens it. Layout checks run in each viewport with one skin; colour checks in each skin
  with one viewport: skins plus viewports, not their product.
- An open tab checks only what it shows, in its own browser. The server does no work for checks
  however many tabs are open.

## Rendered differences

Compare already shows two versions live side by side, with a rail of elements changed in the
files. Both frames also report each `data-id`'s box and computed styles, and the rail adds the
elements that look different ("moved 8 px down", "colour changed"). It catches what a token or
stylesheet change did to elements whose markup did not change.

## Implementation against design

- A screenshot project may name the design it implements. Its cases, skins and viewports pair
  with the design's screens, states, skins and viewports by id; an Admin can correct a pair.
- A pair shows the uploaded screenshot beside the live design at the same viewport and skin, or
  one over the other with a swipe or an opacity slider. The design side stays live; nothing is
  drawn on the server.
- The reviewer judges the differences and comments on the screenshot. There is no automatic
  pixel verdict: real data and font rendering differ even when the build is right.
- Coverage lists what is not matched: design screens and states with no screenshot, and
  screenshots with no design.
- The pair records the design's named version, by default the newest approved one.

## Screens to prototype first

1. Design Review: a Checks panel beside Comments, findings outlined in the live frame.
2. Coverage: each combination shows clean, failing (with counts) or not checked.
3. Compare: rendered differences in the rail, outlined in both pages.
4. Implementation against design: the pair (side by side, swipe, overlay), naming the design a
   project implements, and the unmatched list.

## Delivery, each step a release

1. Prototype the four screens and approve them (no release).
2. Accessibility, formatting, status tones, token drift and overflow, in Review and Coverage.
3. Implementation against design.
4. Rendered differences in Compare; clipping and overlap, once false alarms are measured on the
   sample.
5. Optional, decided separately: a runner for agents with nobody watching. A pinned Chromium
   container (about 1 GB of memory, off unless configured, no egress) opens the same check page
   and returns findings as JSON, never images; `run_checks` and `read_checks` in the API and MCP.

## Left out

Server-drawn images, thumbnails and pixel comparison of designs. Screenshot projects keep their
image comparison. Exported screenshots belong to D6.

## Question

Do agents need to check their work while nobody has the design open? Until step 5 they cannot:
only people see findings. Proposed: ship steps 2 to 4, then decide.
