# System

The D0 screenshot viewer and its installation. Each page names the code it describes and
changes in the same commit as that code ([decision 009](../decisions/009-documentation-structure.md)).
Future work is in [plans](../plans/README.md).

## Installation

`docker-compose.yml` and `.env.example` at the root ([decision 013](../decisions/013-compose-installation.md)).

| Service | Image target | Does |
| --- | --- | --- |
| `backend` | `backend` | Fastify on 4571, internal network only. Before it listens it creates the data folders, migrates `design.sqlite` (or [PostgreSQL](database.md)) and installs the sample (below) ([decision 020](../decisions/020-http-only-operation.md)); healthy when `/api/v1/health` answers |
| `web` | `web` | Nginx on 8080, published at `127.0.0.1:4570`: the built web app, `/api/` to the backend |

Every service is read-only, drops all capabilities, has no new privileges, a 16 MiB `/tmp`
and CPU, memory and process limits. Data lives in the named volume
`beetle-design-<instance>-data`, owned by the image's `node` user (1000); committed blobs may
live in an S3-compatible bucket instead ([storage](storage.md)), and pending sign-ins and rate
limits in Redis ([transient state](transient-state.md)). Releases: [release pipeline](release.md).

## API

Browser sessions, access modes, roles and the supply chain are in [security](security.md); review
state in [review](review.md); .zip imports in [imports](imports.md). Operations: `contracts/operations.json`; bodies: `contracts/schemas/`. Every route declares the roles it admits (`route-access.ts`); **owner** marks the routes that refuse a Viewer's session with 403 `forbidden_role` ([Viewers](security.md#viewers)).

| Operation | Answer |
| --- | --- |
| `GET /api/v1/health` | `{ status: "ok", version, schema }` |
| `POST /api/v1/session` | Same-origin exchange (below). Sets the session cookie; answer `{ csrf, expiresAt, access, role, account }`, `role` `owner` or `viewer`, `account` this session's own `{ kind, name, email, provider }` |
| `GET`, `DELETE /api/v1/session` | Session. `GET`: the same answer again, so a reloaded page gets its CSRF token; never mints a session. `DELETE` (CSRF): signs out this browser only |
| `GET /api/v1/installation` | Session, owner. Access, origin, sign-in provider, owner, push token status ([security](security.md)) |
| `GET`, `DELETE /api/v1/sessions`, `DELETE /api/v1/sessions/{id}` | Session, owner (CSRF on `DELETE`). This account's sessions by opaque id, browser and address; ends one or all |
| `GET`, `POST /api/v1/viewers`, `DELETE /api/v1/viewers/{id}` | Session, owner (CSRF on `POST`, `DELETE`). The allow-list: entries with who signed in through each and their live sessions; add `{ entry }`; remove, ending the Viewer sessions it no longer admits (`{ sessionsEnded }`) ([Viewers](security.md#viewers)) |
| `GET /api/v1/projects` | Session. `{ projects: [{ id, name, createdAt, latest }] }`; `latest` is the newest revision with its counts and `review` (`approved`, `changes`, `openComments` on its cases, from the stored review and the manifest's case ids; no image is read), or `null`; most recent activity first |
| `DELETE /api/v1/projects/{p}` | Session, owner, and CSRF. Removes the project, its revisions, review and uploads, and blobs nothing else names (below); 409 `project_busy` while an upload for it is open or checking; 404 `project_not_found` |
| `GET /api/v1/projects/{p}/revisions/{r}` | Session. `r` is a revision id or `latest`. `{ project, revision, manifest, files, images }`: the manifest as checked at seal, bundle path → SHA-256, and per image its size and thumbnail |
| `GET /api/v1/projects/{p}/revisions?cursor=&limit=` | Session. `{ project, revisions: [{ id, label, createdAt, summary: { cases, shots } }], total, next }`, newest first by arrival time, then id; `limit` 1 to 200 (default 50); `cursor` is the previous page's `next` (400 `invalid_cursor` if not this project's); 404 `project_not_found` |
| `GET /api/v1/projects/{p}/compare?before=&after=&unchanged=` | Session. Each an id or `latest`. `{ project, before, after, counts, entries }`, matched from the two manifests; unchanged entries only with `unchanged=1` ([comparison](comparison.md)); 400 `invalid_request` for a malformed id; 404 `project_not_found`, `revision_not_found`, or `revision_in_other_project` |
| `GET /api/v1/projects/{p}/compare/regions?before=&after=` | Session. Two image hashes named by this project's revisions (else 404 `image_not_found`): where they differ, in After's pixels; 503 `regions_busy` with `Retry-After` when the queue is full |
| `GET`, `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Push token, or session (`PUT`: owner, CSRF). The project's review; `ETag`, and `PUT` needs `If-Match` ([review](review.md)) |
| `GET`, `POST /api/v1/projects/{p}/comment-export` | Session (CSRF on `POST`). The comments that may be exported, and the Markdown report of chosen ones; changes nothing ([comment export](comment-export.md)) |
| `GET /api/v1/activity` | Session, owner. `{ uploads, total }`: the newest 50 uploads that are `open`, `checking` or `refused`, with files and bytes received of total, the manifest's product once read, images checked, and the reason |
| `DELETE /api/v1/activity/uploads/{id}` | Session, owner, and CSRF. Removes a refused upload (below); an open one answers 409 `upload_open` (it expires after 24 hours), one being checked `upload_checking`, a sealed one `upload_closed`; 404 `upload_not_found` |
| `GET /api/v1/blobs/{sha256}` | Session. A shot, board or thumbnail named by a published revision (PNG or WebP, sniffed). `private, max-age=31536000, immutable`, `ETag`, `nosniff`, `sandbox` CSP. Manifests and anything else answer 404 |
| `GET`, `PUT /api/v1/push-token` | Session, owner. GET returns token status and its ETag. PUT also needs CSRF and `If-Match` and reveals the new token once. |
| `POST /api/v1/uploads` | Push token or session, owner (below). Body: every file's path, size and SHA-256. Answer: upload id, the hashes not stored yet, `chunkSize` (8 MiB), `batch` limits |
| `PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` | As above. One chunk as `application/octet-stream`. Answer: bytes received, `complete` |
| `POST /api/v1/uploads/{id}/batch` | As above. Up to 1,000 whole files in one 8 MiB body ([decision 018](../decisions/018-upload-batches.md)). Answer: files and bytes stored |
| `POST /api/v1/uploads/{id}/seal` | As above. Quick checks, then 202 with the upload's status while images are decoded |
| `GET /api/v1/uploads/{id}` | As above. `open`, `checking` with images checked of total, `sealed` with the revision, or `refused` with the reason |
| `POST /api/v1/imports/{format}` | As above. A .zip (`bundle`, `playwright`) unpacked and converted on the server, then the upload steps; 202 with the upload, or 200 for `dryRun=true` ([imports](imports.md)) |
| Anything else | 404 `{ error: "not_found", message }` |

Every response is `no-store`. A request whose `Host` is not the configured origin's host (`BEETLE_DESIGN_ORIGIN`, default `http://127.0.0.1:4570`) or the internal listen address gets 403 `host_not_allowed`, which blocks DNS rebinding. A repeated `Host` or `Origin` header answers 400 `duplicate_header`; headers over 16 KiB answer 431 `headers_too_large`.

Errors carry fixed codes and sentences only, never exception text, paths or stacks (`backend/src/adapters/http/http-errors.ts`): `body_too_large` (413), `unsupported_media_type` (415), `invalid_request` (400, also for bad JSON) and `request_timeout` (408). Unexpected errors are logged and answer 500 `internal_error`.

Socket limits (`serverLimits` in `server.ts`): a request within 5 min (8 MiB chunks need 28 KB/s; imports 30 min), headers within 10 s, idle 30 s, keep-alive 5 s, 1,000 requests and 64 connections.

## Uploads

`beetle-design push`, **Upload screenshots**, imports and any other client use the same steps:

- **Start.** The file list must include `manifest.json` (at most 16 MiB) and no image over
  40 MiB; paths are relative and stay inside the bundle. Open uploads older than 24 hours
  are refused and their staging is deleted when the next upload starts.
- **Chunks and batches.** Bytes go to `staging/<upload>/<hash>.part`. A chunk must start at
  or before the bytes received; an overlap must match (`chunk_conflict`), a gap answers
  `offset_mismatch`. A complete file's SHA-256 is checked (`hash_mismatch` drops it); it is renamed to
  `blobs/sha256/ab/cd/<hash>` (or uploaded to the bucket), written once, shared by every revision. A batch
  (`domain/batch.ts`) is checked whole (`invalid_batch`), then each file takes the chunk path.
- **Seal.** Refuses with `upload_incomplete` until every file has arrived. Then, in the
  request, checks the manifest against its schema; that every shot and board file was
  sent (with any comparison `evidence`), shot hashes match, ids are unique and no unnamed file was sent; that every image
  has a PNG header no larger than 16,384 px per side, and shots have the size the manifest
  gives. Any problem answers 422 `bundle_refused` naming the file and the value found.
- **Decode.** Otherwise the seal answers 202 `checking` and the backend decodes, in the
  background, every image it has not decoded before, with `sharp` (libvips), one at a
  time: every pixel is read, and any decoder error or more than 16,384² pixels refuses the
  whole bundle naming the file. Each decoded image gets one WebP thumbnail that fits in
  480 × 4,096 px; the image's size and its thumbnail are recorded in `images`, so an image
  shared by later revisions is never decoded again. Clients poll `GET /uploads/{id}`.
- **Publish.** When every image is decoded, one transaction creates the project (id from
  the product name unless the upload names one) and the revision with its counts: cases,
  shots, skins, viewports, boards, scanned shots, findings and expected shots missing. The
  same manifest again returns the latest revision unchanged. A refusal keeps its reason.

Checking runs in the backend's memory; after a restart mid-check the upload is `open` and
sealing it again decodes only what was not recorded. 613 images took 22 s, peak 186 MiB ([evidence](../evidence/2026-12-13-image-checks.md)).

**Sample.** The backend installs at startup `/app/sample` (`BEETLE_DESIGN_SAMPLE_DIR`, from `tools/sample/build.ts`) as project `_sample` via the push steps (`application/install-sample.ts`), once (marker `data/backend/sample-installed`, kept by **Remove**); a refusal warns with the reason, removes its upload and the backend starts without it. `BEETLE_DESIGN_SAMPLE=off`. Ids starting with `_` are the installation's: read, review, compare, export and removal routes take `^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$` (`http/params.ts`), pushes and imports the pattern without `_`, and `projectIdFrom` yields `[a-z0-9-]`.
Before installing, a one-time move (`application/move-sample.ts`, marker `data/backend/sample-moved`, also with the sample off) handles project `sample` from earlier releases: absent, nothing; every revision's manifest `product.generator` `beetle-design sample`, `ProjectStore.move` renames it to `_sample` in one transaction (projects, revisions, review, the uploads that published them); some pushed by the owner, it stays theirs and, if any is shipped, the installed marker is cleared so `_sample` is installed. A refused or failed move changes nothing, warns, skips the install and runs at the next start.

Upload routes need the push token (`Authorization: Bearer`; only its SHA-256 is stored) or, with a cookie and no `Authorization`, a session with CSRF on writes
([decision 017](../decisions/017-browser-zip-upload.md)). **Remove** deletes a refused upload
(`application/upload-activity.ts`) or a project with its revisions, review and uploads
(`remove-project.ts`), then blobs and thumbnails nothing names, under the hash's publish lock.

## Comparison

Review and Matrix compare the revision under review (After) with an earlier one (Before), picked in the path: `before=` in the link, `mode=` for the dock's Beside, Alone, Swipe, Diff or Both skins, and Matrix's **Changed since** (`changed=1`). Matching, regions, caches, limits and the screens: [comparison](comparison.md).

## Database

SQLite through `node:sqlite`, WAL, `synchronous = FULL`, or PostgreSQL ([database](database.md)).
SQLite's schema version is `PRAGMA user_version`, now 10: `projects`, `push_tokens`, `blobs`,
`uploads` (the revision a sealed upload published, the manifest's product, the checking mark),
`upload_files`, `revisions`, `revision_files`, `images`, `sessions`, `reviews`, `oidc_owner`,
`viewer_entries`, `identities`. Startup
applies missing steps, each in one transaction, and refuses a database from a newer release.
Known gap: it runs on the backend's main thread; the single owner worker is still to come.
The core reaches it through asynchronous ports (`backend/src/ports/`). A check that guards a write
runs in the store method's one transaction, never in the use case before it.

## Adapters

There is no command line ([decision 020](../decisions/020-http-only-operation.md)). The
[import route](imports.md) converts an archive with one of two adapters
(`backend/src/adapters/imports/`):

| Adapter | Reads |
| --- | --- |
| `bundle` | A folder with `manifest.json` and the files it names |
| `playwright` | A Playwright run (`playwright/`): the JSON report (`results` in the config, else `results.json`, else the only report-shaped JSON file at the top) and the attachments of each test's last try, or without it the `*-snapshots/<name>-<project>-<platform>.png` baselines. A case per test (describe titles and title; section the first describe, else the spec file); skin the project; viewport the PNG's width (390 phone, 834 tablet, 1440 desktop, 2560 ultrawide, else `<width>px`; `beetle-design.playwright.json` may name widths or map a project to a skin and viewport); several attachments at one width are variants. Expected viewports are those any skin captured, so a gap between skins is missing. `test.fixme` in every project: a `known-issue` case with the reason as note and nothing expected. A failed comparison's `-expected.png` is the shot and `-actual`/`-diff` its `evidence`. `accessibility-scan-results` (axe-core JSON, 16 MiB, base64 body or file) belongs to the screenshot it names (`shot`) or the one attached before it: a scan per shot, a finding per `violations[].nodes[]` with selector, HTML `snippet`, and a `box` from `boundingRect` scaled by `testEnvironment.windowWidth` and cut to the image, else `unmeasured` with the reason. Recorded attachment paths from another machine are found below the config's folder or, with leading folders dropped, below the archive's top. Refuses a duplicate shot or case id, a non-PNG, a scan that is not JSON, over 16 MiB or without `violations`, over 100,000 findings, and any path leading outside |

The revision label comes from the import's `revision` option.

## Web

Home fetches the project list and the upload activity, each checked against its contract:

- no answer for 400 ms: "Opening projects"; no project of one's own: two cards, **Push from
  a project** (push token) and **Upload screenshots** (one .zip; a bundle checked by `home/upload` and
  sent like a push, Playwright output [imported](imports.md#staged-imports)); **Add project** is a modal
  dialog with the same cards (focus kept inside, Escape closes, page behind inert);
- **Examples** below Projects (or the cards): ids starting with `_` (the sample), "n example(s)", a line saying pushes never land there, ordinary rows; a Viewer's has no **Remove**; the Projects count leaves them out. `/projects/sample/...` that is unknown links to `_sample` with the same query when it exists;
- projects: three thumbnails (first shot of the first three cases), name, "Revision … · imported …",
  review progress (approved, changes, open comments, a bar, "n of total not reviewed"), **Remove**
  behind a modal dialog and an arrow; the name's link covers the row; bundle counts are in Review;
- **Uploads** first, same row layout: open with bytes and files sent, checking with images checked
  (asked every 2 s), refused with **Remove** and **Details** (`/uploads/{id}`: project, start, reason);
- no answer, or one that breaks the contract: "Beetle Design is not answering" with **Retry**.

Chrome has **Docs** (`/docs/`), the theme button and, on Home, the account (avatar and name; a menu with the email, the provider, **Installation** and, signed in over the network, **Sign out**) at the top right. Installation (`/installation`, `src/features/installation`) shows Access, Sign-in provider, Owner, Viewers (the allow-list: add an email or `@domain`, remove with an inline confirmation that says how many sessions end; "Network only" on a local installation), Push token (**Manage push token** dialog) and Sessions, each browser with **Sign out**, and **Sign out everywhere**; a project's name links to Review. A Viewer's session hides every write control (Remove, New comment, Resolve, the decide buttons, pins) and shows a "Read only" note; in Review `c`, `a` and `r` say read only in the status line instead. The theme follows the system until chosen with the sun or moon button (Home and every screen's middle pill); the choice is kept in `localStorage` and applied before the first paint by `public/theme.js` (`data-theme`). Review (`/projects/{p}/review?case=&shot=&finding=&comment=&revision=&before=&mode=`, `src/features/review`) opens
the latest revision unless the link names one, checks it and its manifest, and shows one case
at a time (Nginx serves `index.html` for any path). The shot sits beside its board or other
skin, fitted, at width or 1:1, or zoomed from 10 to 800 % by a pinch or Ctrl/⌘ + wheel over it (around the pointer, both panels of a pair alike, not remembered: another case opens at the stored size; the dock's size group then shows the percentage), on a chosen surround; images only by hash, thumbnail first. A caption row names only what the path and dock do not: which panel is which (Screenshot and Board, the skins), and for a screenshot alone only a linked finding or "not scanned". The path is the house icon (All projects), the project, the revision under review (truncates first; its hover label says when it arrived), **Compare with** as a history icon ([comparison](comparison.md)) and the case; the middle pill has the screens (current one filled), the theme and the guide's help icon; the review loop is a comments bubble with its open count, previous, the position ("1 / 6"), next, then the pen and the check; the dock groups skins (text), viewports and comparison (icons: Beside, Alone, Swipe, Diff, Both skins), size (Fit and Width icons, 1:1), the surround, Focus and the pin, each with a hover label (after a rest under the pointer, or at once on focus; the pointer can move onto it, Escape hides it). Unpinned, the dock hides until pointed at or focused; on a touch screen the first touch shows it without pressing the control under it. Opening another case is announced politely ("Case 2 of 6: title"), and Escape on All cases, Comments or the case details gives focus back to the button that opened them.
`finding` (a stable key: rule, shot, selector, else the box on a 16 px grid; a box key falls back to the nearest box within 16 px) draws that box stronger, or says it is gone. Finding boxes are buttons: one opens the finding's details (impact, rule, message, measured or `unmeasured`, selector with copy, HTML `snippet`) in a dialog beside it; `i` lists the case's status, board, problems and findings the same way. A shot with `evidence` replaces board and skin modes: Beside (baseline and **Actual · this run**), Alone (Actual, changed regions outlined), Swipe, Diff (the run's diff image, else computed); Both skins off. A `known-issue` case expecting nothing with no shot is "Not captured" with its note; without a case list a skin lacking another's shot is "Missing in X · Y has it".
Comments (pinned by a click, or from the keyboard with **Place pin** in the comment box: a focused crosshair point, arrows 10 px and Shift+arrows 1 px in image pixels clamped to the image, Enter places, Escape returns to the box, the point said in the status line; offered only where pins are placed, Beside and Alone; `pinPlace.ts`, `PinPlacer.tsx`; Resolve, Reopen) and decisions (with the revision and shots decided on) go to
`review.json`; a fixed comment is checked against its shot in the revision with the fix; the queue follows comment state or section order ([review](review.md)). Keys: `j`/`k`/arrows, `s`,
`v`, `b`, `g`, `l`, `i`, `f`, `t`, `c`, `r`, `a`, `p` (pin the dock), `e` ([export comments](comment-export.md)), `?` (guide), Escape, `1` to `4`, `0` (Fit), Shift+`0` (1:1), `+` or `=` and `-` (zoom steps); hover labels, the guide and `aria-keyshortcuts` show them as pressed now. **Keyboard shortcuts** (Help menu, `components/shortcuts.ts`, kept in `localStorage` `beetle-design.shortcuts`, checked on read) turns each off or gives a letter shortcut another free letter; with single keys off, Alt+Shift+key works instead, matched by `event.code` (Option+Shift types other characters on a Mac). No shortcut acts in a field or with Ctrl/⌘, or while the dialog is open. The **?** button is a Help menu: Guide, Keyboard shortcuts and **Show labels** (`beetle-design.labels`; `data-labels` on the root shows a short name under each icon in the pills, dock and Matrix tools, two rows under 1100 px). A five-step guide opens on the first Review in a browser; `?` opens it on every screen (step 2 off Review). Each state says what is wrong.

Matrix (`?view=matrix`, `review/matrix`): cases by section, a row per variant, skin × viewport across; lazy thumbnails
at Fit or a stepped size, cropped or whole, marked for findings, unscanned and missing; an ARIA grid rendering only the
screen and the focused cell ([20,000 shots](../evidence/2026-12-13-matrix-20000.md)). A filter panel on the left (always
open on wide windows, an overlay at 760 px and under; `/` focuses its search) holds search, Show (all or problems only,
then a chip per kind the bundle has: findings, changed in run, known issue, not captured, missing, not in case list, not scanned), **Changed since** a revision, one review state, skin and viewport toggles, all in
the link (`section=` still filters from a link), and the sections shown (Spec files without a case list), which jump the grid. A toolbar across the top holds Fit
and steps (a pinch over the grid steps too, one size per threshold), Crop or Whole, the magnifier (`z`, ⌥), more viewports (under 5 % of cases, `more=1`), the surround and the
bundle's counts (problems link to Coverage or Findings). Coverage (`?view=coverage`): changed in this run, missing (or missing in one skin), not captured, known issues, unlisted, no board reference (if `caseList`), each shown when the bundle can fill it, on the left, unscanned shots per case on the right.
Findings (`?view=findings`): by rule, worst first, then case, each outlined or not measured; with none, scanned and unscanned counts and **See unscanned shots**.

Nginx sends a strict CSP (`default-src 'self'`, no inline script, no eval), `nosniff`,
`frame-ancestors 'none'`; hashed assets are immutable, `index.html` is `no-cache`. Schema
checks are precompiled Ajv code: nothing compiles code at run time. axe, screenshot and keyboard
checks of every screen run in CI: [browser checks](browser-checks.md). Nginx gzips the app's HTML, CSS and JavaScript and the comparison index, 1 KB or more; never images, and no other API answer, so no session or token is in a compressed body.

## Documentation site

`site/`: Astro Starlight, its own `package.json` and lock (not a workspace), Geist served
from the build. Pages: Start, Guides, Concepts, Reference; they describe only what is built.
The `docs` stage of the `Dockerfile` builds it into the `web` image at `/docs/`; the public
copy is built with `DOCS_SITE`, `DOCS_BASE=/design/docs` and an empty `DOCS_APP_URL`.

Nginx serves `/docs/` with its own 404 page, `no-cache` pages and immutable `_astro/` assets.
Its CSP (`site/csp-header.mjs`, built into `docs-csp.conf`) is the app's policy plus a SHA-256
per inline script and style attribute Starlight emits, never `'unsafe-inline'`.
Search (Pagefind) is kept and needs `'wasm-unsafe-eval'` on `/docs/` only. The build fails
on an inline event handler. CI's `ci/docs` job builds the site and fails on a broken link.
