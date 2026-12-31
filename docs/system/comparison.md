# Comparison

Comparing the revision under review (After) with an earlier one (Before). Backend:
`domain/comparison.ts`, `regions.ts`, `application/compare-revisions.ts`, `list-revisions.ts`,
`changed-regions.ts`, `adapters/http/compare-routes.ts`; every route needs a session. Screens:
`web/src/features/review/compare/` and `review/matrix/`.

## Revision list

`GET /api/v1/projects/{p}/revisions?cursor=&limit=`: newest first by arrival time, then id;
`limit` 1–200 (default 50); each `{ id, label, createdAt, summary: { cases, shots } }`, with
`total` and `next` (pass back as `cursor`; null on the last page; 400 `invalid_cursor`).

Revision paging stops on failure. **Retry** asks for the failed next page when earlier pages
are available. The list, comparison index and region requests use their query's cancellation signal.

## Comparison index

`GET /api/v1/projects/{p}/compare?before=&after=&unchanged=` (ids or `latest`) reads only the
two manifests. 404 `project_not_found`, `revision_not_found`, `revision_in_other_project`.

- A slot is case id, variant (`''` default), skin and viewport. In a slot, equal shot ids pair
  first, then equal SHA-256, then the one capture left on each side. Equal hash: `unchanged`;
  else `changed`. Leftovers are `added`/`removed`, or `ambiguous` when both sides have some.
- Entry: `{ kind, case, variant, skin, viewport, before, after }`, each side
  `{ shot, sha256, width, height }` or null. `counts` per kind. Unchanged entries only with
  `unchanged=1`.
- Order: After's sections and cases in manifest order, then Before-only cases; in a case
  After's slots first.
- Cached in memory by the pair of manifest hashes (LRU, 20,000 entries in all, the newest pair always; one build per
  pair). 20,000 captures a side build in about 0.1 s.

A side whose [pictures were cleared](services.md#old-screenshots) has `cleared`; as Before the
page says so instead of comparing.

## Changed regions

`GET /api/v1/projects/{p}/compare/regions?before=&after=` takes two image hashes this
project's revisions name (else 404 `image_not_found`) and is cached by the pair.

- Equal hashes: `same-bytes`, nothing read. Otherwise both are decoded with `sharp`, aligned
  top left, the common area scaled to at most 1024² pixels; a pixel differs when a channel
  differs by more than 3. Changed pixels form 8 px cells joined into boxes (cells double while
  over 20 boxes), in After's pixels.
- `onlyBefore`/`onlyAfter` are bands only one image has; `visible` false means no pixel
  differs and sizes match; `mostDiffers` when one box covers over half of After.
- Over 40 MiB or 16,384 px: `refused` `too_large`; decode failure `undecodable`; over 20 s
  `timeout` (still 200).
- One comparison at a time, 8 pairs running or waiting, then 503 `regions_busy` with
  `Retry-After`. 2,000 results kept in memory.

## Screens

- **Link**: `before=<id>` (also writes `revision=` for After), `mode=` (Beside omitted),
  `removed=` for a Before-only capture, `changed=1` in Matrix.
- **Data** (`compare/data.ts`): revisions 50 a page until After is found; the index per pair;
  regions per hash pair, retried after `Retry-After` up to ten times.
- **Compare with**: **Compare v2 with v1** in the version menu (`VersionPicker.tsx`). While
  comparing, "vs v1" (`ComparePicker.tsx`) stands after it: earlier revisions newest first, the first
  marked previous, **More revisions**, **Stop comparing**. Keyboard: Enter, Space, ↓ open;
  arrows, Home, End; Escape returns. The right panel stays open, so comments and Approve (both on
  After) are at hand. Below 1240 px Before stands above After, and they scroll in the space over
  the panel, which stands under them.
- **Region numbers** (`Regions.tsx`) stand left of their box, level with its middle.
- **Review** (`useComparing.ts`, `CompareBody.tsx`): a chip at the end of the dock
  (`CompareStatus.tsx`) with the kind and one fact (region count, "most of the image differs", "no
  visible difference", size change). What needs a sentence or an action (regions refused, failed or
  busy, with **Retry**; which capture of an ambiguous pair) stands with the pictures.
  Numbered outlines on After in Beside and Alone; a number opens Swipe at 1:1 there. Added and
  removed captures show "No capture" on the missing side and say which they are in the caption.
  An ambiguous pair shows every capture of both sides in Beside, Before in the left column and
  After in the right, each with its own pins (`CaptureGrid.tsx`); Alone and After offer which one.
  A comparison that could not be loaded leaves the ways of comparing in the dock, disabled.
  Not-here, failed, same-revision and slow states have their own cards. Comments, pins and
  decisions act on After.
- **Dock** (`modes.ts`; Beside, Alone, Swipe, Both skins, Difference): `b` steps through the modes that can show the capture. Swipe
  (`Swipe.tsx`, an ARIA slider, ←/→ 5 %) and Diff (`Diff.tsx`, `diffPixels.ts`: After faint and
  grey, differing pixels red, After as it is where none differs; sizes aligned top, the missing part hatched; After stands
  beside it, and the Diff caption counts the regions).
- **Matrix** (`ChangedSince.tsx`, `changes.ts`): **Changed since** keeps cases with a changed,
  added or ambiguous capture; those cells are ringed and flagged, others dimmed; Before-only
  captures form a last section. Flags come from the index; no hidden cell loads an image.
