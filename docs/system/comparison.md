# Comparison

Revision comparison, shipped in 0.4.0 from its [plan](https://github.com/beetlestance/beetle-design/blob/d9c6555d467825b9d417580b80d8ec38907569a9/docs/plans/active/revision-comparison.md).
Backend: `backend/src/domain/comparison.ts` and `regions.ts`,
`backend/src/application/compare-revisions.ts`, `list-revisions.ts` and `changed-regions.ts`,
`backend/src/adapters/http/compare-routes.ts`. Every route needs a session. Screens:
`web/src/features/review/compare/` and `review/matrix/` ([Screens](#screens)).

## Revision list

`GET /api/v1/projects/{p}/revisions` lists one project's revisions, newest first by arrival
time, then id, 50 to a page (`limit` up to 200). Each has its id, label, arrival time and
its case and shot counts; `total` counts them all. `next` is the last id on the page, passed
back as `cursor`; it is null on the last page.

## Comparison index

`GET /api/v1/projects/{p}/compare?before=&after=` matches the captures of two revisions of
the project. Each side is a revision id or `latest`; the answer names both ids, so a link can
keep them. Only the two manifests are read, never an image.

- A capture's slot is its case id, variant (`''` by default), skin id and viewport id.
  Labels, titles, files, findings and scans are ignored.
- In a slot, equal screenshot ids pair first, then equal SHA-256, then the one capture left on
  each side. An equal hash makes a pair `unchanged`, any other pair `changed`.
- A capture left over is `added` or `removed` when the other side has nothing left in the
  slot, else `ambiguous`. A renamed case or slot is a removal and an addition.
- `counts` has `changed`, `added`, `removed`, `ambiguous` and `unchanged`, each a number of
  entries. An entry is `{ kind, case, variant, skin, viewport, before, after }`; `before` and
  `after` are `{ shot, sha256, width, height }` or null.
- Unchanged entries are left out unless `unchanged=1`; `counts.unchanged` still counts them.
  An After capture with no entry is unchanged.
- Order: After's sections as they first appear, its cases in manifest order, then cases only
  Before has, in Before's order. In a case, After's slots first; in a slot, entries with an
  After capture in After's order, then Before's. Swapping the pair swaps added and removed.

An index is kept in memory by the pair of manifest hashes, least recently used first out,
up to 80,000 entries in all; two requests for one pair build it once. 20,000 captures on
each side build in about 0.1 s. With 10 % of them changed the answer is 0.68 MB of JSON
(6.8 MB with `unchanged=1`), before Nginx compresses it.

## Changed regions

`GET /api/v1/projects/{p}/compare/regions?before=&after=` takes two image hashes, not an
entry: the result depends only on the two images, so it is kept by the hash pair whatever
revisions or slots name them. Both must be decoded images (shots or boards) that this
project's revisions name; anything else is 404 `image_not_found`.

- Equal hashes answer `same-bytes` with no regions, and nothing is read.
- Otherwise both images are decoded with `sharp`, aligned at the top left, and the area both
  have is scaled with one factor to at most 1,048,576 pixels (1024², keeping the aspect).
  A pixel differs when a channel differs by more than 3 of 255.
- Changed pixels are gathered into 8 px cells; touching cells join into one box. While there
  are more than 20 boxes the cells double. Boxes are in After's pixels, top to bottom.
- `onlyBefore` (in Before's pixels) and `onlyAfter` (in After's) are the bands to the right
  and below that only one image has. `visible` is false when no pixel differs and the sizes
  match: an encoding change. `mostDiffers` is true when one box covers over half of After.
- An image over 40 MiB or 16,384 px on a side answers `refused` with `too_large`, one that
  fails to decode `undecodable`, and decoding that takes over 20 s `timeout`; `visible` and
  `mostDiffers` are then null. The answer is still 200.

One comparison runs at a time. Up to 8 different pairs may be running or waiting; one more
answers 503 `regions_busy` with `Retry-After`. Results (not timeouts) are kept in memory for
2,000 pairs; nothing is written to disk. A 1440 × 900 pair takes about 40 ms.

## Screens

**Link.** `before=<revision id>` names Before for Review and Matrix alike; picking one also
writes `revision=` (After), so a later upload does not move the pair. `mode=` is the dock's
mode while comparing (Beside is left out), `removed=` a capture only Before has, `changed=1`
Matrix's filter. Back and Forward step through picks; mode changes replace the entry.

**Data** (`compare/data.ts`). The revision list, 50 a page, fetched until After is found so
"previous" is the one just before it; the index per pair (`['compare', project, before,
after]`, never stale), asked once more after a failure unless it says the revision is not
here; regions per pair of hashes, asked again after `Retry-After` while busy (ten tries).

**Compare with** (`ComparePicker.tsx`), after the revision in the path. A menu button: a
history icon named "Compare with an earlier revision", or "vs <label>" while comparing (a red dot when the link's Before is not
here). Open: earlier revisions newest first with their arrival time, the first marked
previous, then **Stop comparing**; **More revisions** past 50. With one revision it is off,
"Only revision", and says why. Enter, Space or ↓ open it; ↑ ↓ Home End move; Escape returns
to the button; Tab leaves; the screen's single keys stay out while it is open.

**Review** (`useComparing.ts`, `CompareBody.tsx`). A status line names the capture's state and one
short fact, never what the path ("vs <label>" is Before) or the dock (skin, viewport, mode) shows:

| State | Stage |
| --- | --- |
| changed | The region count, `most of the image differs`, `no visible difference`, `only the size differs`, a refusal's reason, or busy with the wait; sizes that differ as `1440 × 1000 → 1440 × 900` (not in Beside, whose captions carry them); numbered outlines on After (Beside, Alone); a number opens Swipe at 1:1 there |
| unchanged | The kind alone |
| added | `no Before capture`; Before's box says "No capture", "Nothing to compare the After with." |
| removed | `no After capture`; Before (`removed=`), After's box "No capture" with why comments and decisions are off, **Open previous capture** (Review on Before by id) |
| ambiguous | `2 captures in Before, 1 in After`: "Which After capture" switches the shot, "Which Before capture" the Before shown |

Captions: Beside "Before · <label>" and "After · <label>", with each size only when the two
differ; Both skins the skin names; Alone, Swipe and Diff none (Swipe's knob says Before and
After; the images' names keep side and revision). Not here (malformed id, another project's or an unknown revision), failed (Retry), Before
equal to After, and slow loading each have their own card, with **Compare with <previous>**
and **Stop comparing**. `j`/`k` and the case list are unchanged; comments, pins and
decisions act on After.

**Dock** (`modes.ts`). Beside, Alone, Swipe, Diff, Both skins; `b` steps through those that
can show the capture. Not comparing, Swipe and Diff are against the board and off without one.
While comparing they need both captures (off with the reason for added, removed, ambiguous);
a removed capture shows Beside only. Swipe (`Swipe.tsx`): Before left of the handle, an ARIA
slider (←/→ 5 %, Home, End, drag). Diff (`Diff.tsx`, `diffPixels.ts`): a canvas, After at 30 %
brightness, pixels that differ (a channel by more than 3, or 16 when scaled to at most 2 Mpx)
lit amber. Different sizes align at the top; the part one side lacks is hatched and named
("Only in After: rows 900–1000").
Pins are placed in Beside and Alone only.

**Matrix** (`ChangedSince.tsx`, `changes.ts`). **Changed since <label>** in the filter panel
keeps the cases with a changed, added or ambiguous capture; with no Before it picks the
previous revision. Those cells are ringed and flagged, unchanged cells in the same rows dimmed;
captures only Before has are outlined rows in a last section, "Only in the earlier revision ·
N captures" (each row "Still in this revision, …" or "Not in this revision"), and open Review
on the capture. A cell's name gives its kind; the chip names the revision.
The change counts lead the counts row. A cell opens Review comparing. Flags and rings come
from the index; no image is asked for a hidden cell.
