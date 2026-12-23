# D3: checks on the live page

Status: approved (24 Dec 2026), phase D3 ([roadmap](../roadmap.md)). Step 1, the prototype, is
approved (decision 001); step 2 shipped in 0.21.0 ([web](../../system/web.md#checks)), step 3 in
0.22.0 ([web](../../system/web.md#design-and-implementation)), step 4 in 0.23.0.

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

Both belong to one project. A project may have a design, an implementation, or both; with only
one of them it looks as it does today.

## Where the checks run

- One checks module runs inside the sandboxed frame, on the rendered page, through its DOM and
  computed styles, never the source. The same module serves a later runner (step 5).
- It is a second frame page (`/frame/check.html`), its script inline and admitted by hash like the
  live frame's, so axe-core (about 640 KB) loads only when checks run. The sandbox and "requests
  nothing" stay.
- Results live in the page's memory, as Coverage's do today; nothing is sent to the server. They
  are labelled "checked in this browser": layout can differ between browsers and fonts.
  Decision 007 says so.

## Checks

A finding names its rule, severity (error, warning, notice), combination, the element's
`data-id` and file, its box and a plain sentence.

| Check | What it measures on the rendered page |
| --- | --- |
| Accessibility | axe-core (pinned), WCAG 2.2 A and AA rules, contrast included |
| Formatting | Visible text with `NaN`, `undefined`, `null`, `[object Object]`, `Infinity`, `Invalid Date` or an unfilled `{{…}}` |
| Status tones | An element marked with a tone (`data-tone`) uses colours that are not that tone's tokens |
| Token drift | A computed colour, font size, radius or spacing that no token of the active skin produces |
| Overflow | The page scrolls sideways, or an element scrolls both down and sideways |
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

## One project, Design or Implementation

A project with both has one toggle, **Design | Implementation**, beside the view tabs. Every view
works on the side chosen, and the choice is in the link:

| View | Design | Implementation |
| --- | --- | --- |
| Review | The live page | The uploaded screenshot |
| Matrix | Live cells | Screenshots |
| Findings (new for designs) | The checks below | Findings uploaded with the screenshots |
| Coverage | Combinations checked, failing, not checked | Captured, missing, not captured |

- Switching keeps the place: the same screen, state, skin and viewport on the other side. When
  the other side has no match, the view says so ("Not implemented yet", "Not in the design").
- In Review, **Compare with design** shows the screenshot and the live page together: side by
  side, swipe, or an opacity slider. The design stays live; nothing is drawn on the server.
- Cases, skins and viewports pair with the design's screens, states, skins and viewports by id;
  an Admin can correct a pair. The screenshot revision is held against a named version of the
  design, by default the newest approved one.
  (As built: approval is per screen, so Compare uses the version approved for the screen, and views
  of the whole project the newest named one.)
- Comments, decisions and history stay with their side: design comments pin to elements and
  versions, implementation comments to screenshots and revisions. Approving one never approves
  the other.
- There is no automatic pixel verdict: real data and font rendering differ even when the build
  is right. The reviewer judges.
- Today a project is either `screenshots` or `design`, and a design has no revisions. The project
  gains both sides, and an upload names the project it belongs to (`?project=`). Existing
  projects keep working unchanged; joining two existing projects is left out.

## Screens to prototype first

1. The Design | Implementation toggle in Review, Matrix, Findings and Coverage, with the "no
   match" states and a project that has only one side.
2. Compare with design: side by side, swipe and opacity.
3. Design Review: a Checks panel beside Comments, findings outlined in the live frame; the
   design's Findings and Coverage with results.
4. Compare of two design versions: rendered differences in the rail, outlined in both pages.

## What the prototype settled

- The toggle sits in the middle pill before the view tabs; the path beside it names the side's
  own version (`v11`) or revision (`r8`). On a phone the toggle stays in the top bar.
- Checks and uploaded findings share one panel and one button beside Comments.
- One line per rule and element, with where it happens ("Light · every viewport"); repeated rows
  count. Token drift groups by value.
- The states list names a missing side in place ("not implemented", "not in the design").
- Compare with design starts from the implementation, against the `ideal` profile. The swipe
  divider drags, jumps to a click and moves with the arrow keys.
- "Looks different" leaves out elements that only moved because a neighbour or parent did.

## Delivery, each step a release

1. Prototype the four screens and approve them (no release). **Done.**
2. Accessibility, formatting, status tones, token drift and overflow, in Review, Findings and
   Coverage. **Shipped in 0.21.0.**
3. Both sides in one project: the toggle, pairing and Compare with design. **Shipped in 0.22.0.**
4. Rendered differences in Compare; clipping and overlap, once false alarms are measured on the
   sample. **Shipped in 0.23.0.** On the sample neither check reported anything, in any state
   and content that loads, at each viewport; each found the fault planted in a copy.
5. **Open.** Optional, decided separately: a runner for agents with nobody watching. A pinned Chromium
   container (about 1 GB of memory, off unless configured, no egress) opens the same check page
   and returns findings as JSON, never images; `run_checks` and `read_checks` in the API and MCP.

## Left out

Server-drawn images, thumbnails and pixel comparison of designs. Screenshot projects keep their
image comparison. Exported screenshots belong to D6.

## Question

Do agents need to check their work while nobody has the design open? Until step 5 they cannot:
only people see findings. Proposed: ship steps 2 to 4, then decide.
