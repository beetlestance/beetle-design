# Viewer (phase D0)

Status: active, approved 13 December 2026. Layout chosen from the four prototype options
(Matrix, Inspector, Wall, Review queue): **Review** for focus, **Matrix** for overview.
The approved prototype, `prototypes/viewer/viewer.html`, is kept locally and not committed:
it shows the intended layout, and its code is not reused.

## Outcome

A person opens a **review bundle**, sees every screen × state × skin × viewport, and
reviews one case at a time at full size. Each decision and comment is saved in a file an
agent reads and resolves in one pass, so review rounds with an agent take one batch
instead of many messages.

D0 does not edit designs, run checks, render live HTML or offer an agent API. Agents use
the review file directly ([review file plan](review-file.md)).

## First user and input

Beetle Lab's screenshot suite (`beetle-lab/web/visual`) produces the raw material.
Checked on 13 December 2026:

| Input | Today |
| --- | --- |
| Screenshots | 490 PNG baselines, 245 per skin (`darkroom`, `scarab`) |
| Case list | `CASES.md` and `CASES-runs.md`: 199 cases, 192 `[x]` and 7 `[!]`, with Penpot board names, notes and expected viewports |
| Accessibility | One JSON file per scanned shot in `dist/a11y/raw/`; the last local run scanned 39 shots |
| Design references | Penpot board exports named by slug (`gallery.mjs`): 170 matched to cases |

The viewer never reads these directly. An **adapter** converts them into the bundle
format below. Beetle Lab is the first adapter, a generic Playwright folder the second.

## Review bundle

A folder with one manifest, validated by a JSON Schema shipped with the viewer.

```text
bundle/
  manifest.json      product, revision, skins, viewports, cases, shots, scans, findings, boards
  shots/             PNG screenshots; paths are listed in the manifest
  boards/            optional design references (Penpot or Figma exports)
review.json          decisions and comments, exchanged with the installation (review file plan)
```

| Manifest entry | Fields |
| --- | --- |
| `product` | name, revision (commit or label), generated time, generator name and version |
| `skins`, `viewports` | id and label; viewports also width |
| `cases` | id, section, title, board name, declared status (`captured`, `known-issue`, `not-written`), note, expected viewports; top-level `caseList` says whether a case list was read (Playwright runs have none) |
| `shots` | case id, variant, skin, viewport, file path, width, height, SHA-256 |
| `scans` | shot id and tool: proof that a shot was checked |
| `findings` | shot id, tool, rule, impact, message, selector, optional box on the screenshot |
| `boards` | case id, viewport, file path |

A shot without a `scans` entry is **not scanned**, never "clean". A case with expected
viewports but no shot for one of them is **missing**, never hidden.

## Screens

Two working views and two lists, switched with tabs or keys `1` to `4`. Everything floats
over a full-screen surface, 16px from the window edge, grouped by job ([decision
012](../../decisions/012-neutral-viewer-chrome.md)). Review has four permanent layers: the
path at the top left (home / project / case: where am I), the middle pill (tabs, theme, **?**
guide: what am I looking at), the review loop at the top right (what do I do next) and the
view dock (how do I see it). The queue, comments, case details and comment popover open on
demand from the control that owns them. In Matrix the filters are a floating card on the
left. Navigation does not collapse; focus mode is the one way to hide it.

| Screen | Purpose | Shows |
| --- | --- | --- |
| **Review** (default) | Focus: one case at a time | The screenshot at full width beside its board; case note, findings drawn as boxes; comments for this case; floating buttons to comment, request changes or approve |
| **Matrix** | Overview and comparison across cases | Cases down, skin × viewport across, thumbnails at Fit or a stepped size; review status per case; clicking a cell opens it in Review. Each row is one framed strip: thumbnails touch, and a 1px translucent mid-grey frame and seams, drawn over the thumbnails, show where each shot ends against any screenshot, surround or theme, and each column is exactly as wide as its thumbnails. An empty slot is a light outline, not a filled tile. Gaps run only between rows, never between columns, because crossing gaps make phantom dark spots that pull the eye (the Hermann grid illusion) |
| Coverage | What is missing | Expected but not captured, captured but not listed, known issues, unscanned shots (as a count per case), listed cases with no board |
| Findings | What the checks found | Findings grouped by rule, then case; clicking one opens Review with the box highlighted; links name a finding by a stable key, so they survive later revisions |

Screens use the width they have on wide monitors. Matrix keeps three controls apart:
- **Scale** sets density only. **Fit** (the default) fills the width, capped so a row stays
  under about a third of the window height; − and + (`-`, `=`) step from there. The grid is
  left-aligned, so scaling never shifts the first column.
- **Framing**: **Crop** fills each tile from the top; **Whole** letterboxes the whole page.
- **Magnifier**: hold ⌥ over a thumbnail, or press `z`, for an actual-size loupe.

Coverage and Findings flow into columns about 620px wide: three on an ultrawide, one on a laptop.

### Review

- One case fills the screen, as on a design canvas; vertical space goes to the screenshot:
  - The case is a breadcrumb in the top-left pill (project / case), with its review mark
    and first problem; it, or `i`, opens the case details (section, note, every problem).
  - Captions ("Board · Upgrade / States", "not scanned") sit on a 22px line above each
    image, never on it, because the top of a screen is exactly what is under review.
  - The view dock is pinned by default. Its pin (`p`) lets it hide: unpinned, it slides away
    while the pointer works, leaving a handle, and returns near the bottom edge, on focus or
    on a key. The choice is remembered.
- The review loop is one pill at the top right, in the order the work happens:
  **Comments** (`t`, with a count of open comments), previous, the position ("3 of 40", which
  opens **All cases**, `l`), next, then two round icon buttons with tooltips:
  **Request changes** (pencil, `r`) and **Approve** (check, `a`, the one strong fill on
  screen). The queue and comments panel drop below it, one at a time, over the screenshot.
- Queue order, by default: comments marked fixed and waiting for the reviewer, then
  comments whose screenshot changed, then cases with findings, known issues or missing
  shots, then open comments, then the rest. Section order is the alternative. Both are
  chosen in the queue sheet.
- A floating dock at the bottom of the canvas holds skin, viewport, variant, comparison,
  size and surround, as icons with tooltips. Comparison is **with board** (the default when a board exists),
  screenshot alone, swipe, difference, or both skins. Size is fit (the whole screenshot is
  visible, the default), fit to width, or 1:1. Surround is the grey around the
  screenshot: dark, mid or light ([decision 012](../../decisions/012-neutral-viewer-chrome.md)).
- Commenting takes no permanent space: clicking the screenshot opens a comment popover
  there, like a line comment on GitHub; `c` opens it without a pin. **Request changes** (`r`) sets the decision, or opens the comment box first if the case has no open comment.
  Requesting changes needs text; **Approve** does not.
- The comments panel floats on the right and has a **New comment** button. Each comment shows its state (open, fixed, resolved, reopened), with **Resolve**
  and **Reopen** for fixed ones.
- Review works without deciding anything. Keys: `→`/`j` next, `←`/`k` previous, `s` skin, `v` viewport, `b` comparison, `c`
  comment, `r` request changes, `a` approve, `l` queue, `i` case details, `t` comments panel, `g` surround, `f` focus mode (screenshot only; Escape leaves it), `p` pin or unpin the dock, `?` guide.
- Every control shows a hover label with its shortcut keys as key caps, and a hint where one
  helps ("Comment `c`, or click the screenshot to pin a comment").
- **First use.** A five-step guide dims all but the control it explains (path, screens,
  review loop, screenshot, dock), then shows the keys. Skip, Escape or **Start reviewing**
  (**Back to Matrix**, **Coverage** or **Findings** on those screens) close it; **?** reopens it. It dims chrome only, never the screenshot (decision 012).
- **Accessibility**: [viewer-accessibility.md](../proposed/viewer-accessibility.md), built with
  the viewer, not retrofitted.

### Matrix

- Viewports with shots for fewer than 5 % of the shown cases are folded into a
  "more viewports" toggle instead of taking a full column.
- Filters: section, problems, review status (not reviewed, approved, changes, open
  comments), skin, viewport; search on id, note and board.

Every case, shot and comment has a link that can be pasted into a pull request.

## Delivery

The viewer is part of a Docker Compose installation ([foundations](foundations.md)):

```text
cp .env.example .env && docker compose up -d          → http://127.0.0.1:4570
npx beetle-design push beetle-lab ../beetle-lab/web/visual --to http://127.0.0.1:4570
```

- `push` runs an adapter, builds the manifest and uploads only the files the installation
  does not have; the installation validates the bundle and makes thumbnails once.
- Every decision and comment is saved at once in the installation; agents read and write
  it as `review.json` through the API or `beetle-design review pull` and `push`.
- Loopback only by default; no request leaves the machine. Network access is opt-in.

## Limits

Bundles are untrusted input. The viewer enforces:

| Limit | Value |
| --- | --- |
| Manifest size | 16 MiB |
| Shots per bundle | 20,000 |
| Single image | 40 MiB and 16,384 px per side |
| Findings per bundle | 100,000 |
| Review file | 8 MiB; 50,000 comments; 4,000 characters per comment |
| Paths | Relative, inside the bundle folder; no links outside it |

A bundle or review file over a limit is refused with the limit it broke, not partly shown.

## Acceptance

- Beetle Lab's bundle opens with exactly the counts its case list and baselines give
  (13 December 2026: 199 listed cases, 7 known issues, 6 captured cases not listed,
  490 shots, 6 expected shots missing), with unscanned shots reported as unscanned.
- A full review of 200 cases is possible with keyboard only, one case at a time.
- Every decision and comment is in `review.json` immediately, and survives a restart.
- An agent that edits `review.json` as the [review file plan](review-file.md) describes
  sees its changes reflected on the next load, including "changed since comment".
- The matrix stays responsive with 20,000 shots (virtualised grid, thumbnails only).
- The viewer passes its own axe scan (WCAG 2.2 AA).
- No request leaves the machine.

## Not in D0

Editing designs, running checks, live HTML rendering, comparing two bundles, the agent
HTTP and MCP API, Penpot connection, accounts. Each has a later phase in the
[roadmap](../roadmap.md).
