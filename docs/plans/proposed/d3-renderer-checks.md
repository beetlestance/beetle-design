# D3: pinned renderer and checks

Status: proposed (23 Dec 2026), phase D3 ([roadmap](../roadmap.md)). Needs approval, then an
approved prototype of the screens (decision 001), before any backend work.

## Outcome

Every named version of a design is drawn by a pinned browser on the server, in every
combination it claims, and checked there: accessibility, layout, formatting, status tones and
token drift. A reviewer sees where a version fails without opening each combination, and
compares two versions pixel by pixel. An agent reads the same findings through the API and MCP,
fixes them, and asks for the checks again. Checks read the rendered page through the DOM and the
network, never the source (decision 007), so the same checks can later run on an implementation.
Findings inform; they never block naming or approving.

## Renderer

- A third, optional service, `renderer`: an image this repository publishes, built on a pinned
  Playwright Chromium release with bundled fonts, signed and listed with the other images. Off
  unless `BEETLE_DESIGN_RENDERER_URL` is set; without it the installation works as today and the
  check screens say the renderer is off.
- Internal network only, no egress, read-only file system, no database or storage credentials.
  The backend sends a job (the version's files, the combinations, the page size); the renderer
  answers with images and measurements. It never fetches anything: every request the page makes
  is answered from the job or refused, and a refused request is itself a finding.
- Deterministic drawing: the same frame page and runtime as the browser's live frame, fixed
  locale, time zone and clock, animations and caret off, device scale 1 (2 on request), fonts
  from the image only. The renderer's version is part of every result, so a new browser build
  draws again instead of reusing old results.
- One page at a time per renderer by default (`BEETLE_DESIGN_RENDERER_CONCURRENCY`), 20 s per
  combination, a memory limit on the container, one version at a time in the backend's queue.
  About 1 GB of memory and one CPU while working; idle it holds the browser only.

## Load does not follow viewers

The renderer works per version, never per viewer. A thousand open tabs cost it nothing:

- Drawing starts only when a version is named or a draft is asked for; requests for the same
  design and files join the job already queued or running, and "Run checks" is accepted at most
  once a minute per design whoever presses it.
- Tabs read stored results: images by hash (immutable, cached by the browser and Nginx), findings
  with an ETag. The live frame stays in each reader's browser, as today.
- The check status rides on the head poll each tab already makes (every 2 s while visible), so
  no new polling is added; a hidden tab polls nothing.
- The queue is bounded (one version drawing, 20 waiting per installation; past that 503
  `renderer_busy` with `Retry-After`), so a burst of agents cannot pile up work either.

## What is drawn

- A combination is screen × state × content profile × skin × viewport, as `states.json` and
  `design.json` claim them. At most 500 per version; past that the first 500 in file order are
  drawn and the rest reported as not drawn.
- Named versions are drawn and checked automatically when named. A draft is checked on request
  ("Run checks", `POST …/design/checks`, the MCP tool), at most once a minute per design.
- Results are kept by the hash of the files a combination uses plus the renderer version, so an
  unchanged screen is not drawn again. Images go to the blob store and count as named while their
  version exists.

## Checks

Each finding names the rule, the combination, the element's `data-id` and file, its box, and a
plain sentence. Severity: error, warning, notice.

| Check | What it measures on the rendered page |
| --- | --- |
| Accessibility | axe-core (pinned), WCAG 2.2 A and AA rules, contrast included |
| Overflow | The page scrolls sideways at the viewport width; an element extends past its scrolling ancestor |
| Clipping | Text cut by `overflow: hidden` or a fixed height without an ellipsis the style asks for |
| Overlap | Two elements with text or controls intersect when neither is positioned to overlay the other |
| Formatting | Visible text with `NaN`, `undefined`, `null`, `[object Object]`, `Infinity`, `Invalid Date` or an unfilled `{{…}}` |
| Status tones | An element marked with a tone (`data-tone`) uses colours that are not that tone's tokens |
| Token drift | A computed colour, font size, radius or spacing value that no token of the active skin produces |
| Network | Any request the page makes (the frame should make none) |

## Pixel comparison

Two versions' images of the same combination are compared with the changed-regions method
screenshot projects use (8 px cells, boxes, same limits). Compare gains a Pixels mode beside the
changed elements; Matrix may use the drawn images as thumbnails when they exist.

## API and agents

| Route | Who | Does |
| --- | --- | --- |
| `GET …/design/checks?version=` | read | Status (queued, drawing, done, renderer off), counts and findings, paged |
| `POST …/design/checks` | edit designs | Check the head draft now |
| `GET …/design/renders/{hash}` | read | One drawn image |
| `GET …/design/compare/pixels?before=&after=&combination=` | read | Changed regions of two drawn images |

MCP gains `run_checks` and `read_checks`; the skill describes the loop: edit, run checks, read
findings, fix.

## Screens to prototype first

1. Design Review: a Checks panel beside Comments for the screen and state on view, findings
   outlined in the live frame like pins, and the version's status (drawing, done, renderer off).
2. Coverage of a design: each combination shows drawn, failing (with counts) or not drawn.
3. Compare: Pixels mode with changed regions on the two drawn images.
4. Installation, General: renderer status (off, ready, busy, its browser version).

## Delivery, each step a release

1. Prototype the four screens and approve them.
2. The renderer image and service, drawing and storing combinations, pixel comparison in Compare,
   renderer status.
3. Accessibility, formatting, overflow and network checks; the Checks panel, Coverage, the API
   and the MCP tools.
4. Clipping, overlap, status tones and token drift.

## Questions

1. Draw every claimed combination of a named version (up to 500), or only the entry screen in
   every skin and viewport unless asked? Proposed: every claimed combination.
2. Drafts only on request, and named versions automatically? Proposed: yes.
3. Findings never block naming or approval? Proposed: yes, people decide.
4. Turning the renderer on in production adds a container of about 1 GB and one CPU to the
   design service. Proposed: build it off by default, and decide on production after step 2.
