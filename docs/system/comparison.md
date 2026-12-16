# Comparison

What is built of the [revision comparison plan](../plans/active/revision-comparison.md): the
backend only. No screen uses it yet. Code: `backend/src/domain/comparison.ts` and `regions.ts`,
`backend/src/application/compare-revisions.ts`, `list-revisions.ts` and `changed-regions.ts`,
`backend/src/adapters/http/compare-routes.ts`. Every route needs a session.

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
