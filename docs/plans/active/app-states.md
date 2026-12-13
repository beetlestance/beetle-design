# Home, empty, loading and error states

Status: active, approved 13 December 2026. Part of phase D0. The approved prototype covers a
bundle that loads and has content; this plan covers everything else a person sees. Each
state is prototyped and approved before it is built, as the viewer was: open
`prototypes/viewer/home.html` (local, not committed) and pick a state from the **Prototype
state** pill at the bottom right.

## Rule

Follow Beetle Lab's "truthful state" rule: loading, empty, not measured, stale, error and
ready are different states and look different. Nothing shows invented progress, and a
missing value is never shown as zero. In this product the sharpest case is already in the
viewer plan: **not scanned is not clean**.

## Home

Home is the root of the installation ([foundations](foundations.md)). The home icon in
the path always leads here.

- **Projects**, most recent activity first. Each row: product name, revision, when it
  arrived, review progress (approved, changes, open comments, not reviewed) as a thin bar
  with numbers beside it, and a strip of three thumbnails.
- An upload in progress shows real bytes and files ("41 of 72 MB, 212 of 380 files"),
  then "making thumbnails" with a count. A refused upload stays in the list with the limit
  it broke, **Details** and **Remove**. Nothing is dropped silently.
- **Add project** opens the three ways in: the `push` command for each adapter with a copy
  button, **Upload a bundle** (.zip), and **Open the sample**.
- Floating chrome like the viewer: the mark and name at the top left, theme at the right;
  no tabs.

## First run

Home with no projects. One centred card, no illustration needed:
- "Review every screen before it is built." and one line on what a bundle is.
- The same three ways in as **Add project**: push, upload, sample.
- **Open the sample** opens a small example project, so a first-time reviewer can learn
  the viewer, with its guide, before importing anything of their own. The sample ships
  inside the image and `setup` installs it by default, so a new installation's Home
  already lists it; removing it is one click, and it is never reinstalled over a removal.

## Empty states inside a project

| Where | When | Shows |
| --- | --- | --- |
| Review | All cases decided | "All 205 cases reviewed": counts of approved and changes, open comments, **Export review.json**, and the next step for the agent |
| Review | A case has no screenshot | Exists today: "No screenshot for this case", plus which skin and viewport were expected |
| Review | No board for this viewport | Board comparison modes disabled with the reason in their hover label |
| Queue | A filter matches nothing | "No cases match" and **Clear filter** |
| Matrix | Filters match nothing | The same, inside the grid area; the filter rail stays |
| Coverage | Nothing missing | "Every expected shot was captured", only when the case list was read (the manifest's `caseList`); "No case list in this bundle" otherwise |
| Review | Linked finding gone | The shot opens; its caption says "The linked finding is not in this revision" |
| Findings | No findings | "No findings in 39 scanned shots; 451 shots not scanned". Never "No problems" |
| Comments | None on a case | Exists today |

## Loading

- The chrome renders at once: path, tabs and dock appear before the manifest arrives, and
  the stage shows the chosen surround with nothing on it.
- No spinner for the first 400 ms. After that, one quiet line in the stage, "Opening
  205 cases", with a real count, never a percentage the viewer cannot know.
- Screenshots: the thumbnail first, then the full image. The box is sized from the
  manifest's width and height, so nothing moves when the image arrives.
- Matrix: each tile is the surround colour until its thumbnail arrives; no grey shimmer.
- `push` prints counts as it goes (cases, shots, files sent, thumbnails made) and a final summary
  that matches the bundle's acceptance counts.

## Errors

| Error | Shows |
| --- | --- |
| Bundle fails the schema or a limit | A full page naming the file, the field or limit and the value found; nothing partly shown |
| One image unreadable | That tile and that stage show "Image could not be read" and the file name; the rest works |
| The review changed elsewhere | Banner: "review.json was changed outside the viewer, probably by an agent." **Reload** keeps nothing unsaved hidden: an unsent comment stays in the composer |
| A write failed | Banner with the reason; the decision is not shown as saved |
| The installation stopped answering | Banner "Beetle Design is not answering" with **Retry**, like Beetle Lab's connection banner |
| Unknown link | "No case `abc` in this bundle" with a link to the queue |

Banners float just above the dock, never over the top of the screenshot, for the same
reason captions sit above it. Errors use the warning and error status colours only; the chrome stays neutral
([decision 012](../../decisions/012-neutral-viewer-chrome.md)).

## Logo and favicon

Beetle Lab's mark is an amber scarab shell drawn in SVG (`BeetleMark.tsx`,
`favicon.svg`). Beetle Design needs a sibling: the same drawing style and line weight,
recognisably the same family, with its own motif, for example the shell divided into a
grid of panes (screens reviewed side by side) or a shell seen through a loupe. Decision
012 keeps the chrome achromatic, so the mark is the one place a brand colour appears,
and only in the favicon and on Home, never in the review chrome.

**Chosen, 13 December 2026: Panes, in Beetle Lab's amber** (`#F2A541`): the shell divided
into four panes, so the two products read as one family and differ by what is cut into
the shell. Favicon: `web/public/favicon.svg`.

Three options were drawn in `prototypes/viewer/logos.html` (local) at 16, 32 and
128 px on dark and light, in a browser tab, in the name lockup and beside Beetle Lab's
mark: **Panes** (the shell in four panes), **Loupe** (one eye a lens), **Approve** (the
seam a tick). Each can be seen in Beetle Lab's amber or two other shell colours. The
favicon files (`prototypes/viewer/logos/`) adapt to `prefers-color-scheme`, as Beetle
Lab's does.
