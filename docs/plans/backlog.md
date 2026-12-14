# Backlog

Status: active. Open product work and questions only. Built so far: [system](../system/README.md).

## Next actions

| Step | Owner | Done when |
| --- | --- | --- |
| Review these documents | Maintainer | Done, 13 December 2026 |
| Viewer prototype | Agent | Done: four options built, 13 December 2026 |
| Choose one option | Maintainer | Done: Review for focus plus Matrix for overview ([decision 011](../decisions/011-review-comments-as-agent-tasks.md)) |
| Merged prototype | Maintainer | Done: `prototypes/viewer/viewer.html` approved, 13 December 2026 |
| Move the viewer plan to `active/` | Agent | Done: decisions 001–012 accepted, 13 December 2026 |
| Foundations | Maintainer | Done: approved 13 December 2026, decisions 013 and 014; mark Panes in amber, port 4570 |
| Home, empty, loading and error states | Maintainer | Done: [app-states](active/app-states.md) approved 13 December 2026; sample ships in the image and installs by default |
| D0 walking skeleton | Agent | Done: `docker compose up -d` serves Home on 127.0.0.1:4570 |
| D0 uploads and `push` | Agent | Done (#1): `push bundle` sends only missing blobs in chunks; Home lists real counts; limits refuse the whole bundle with the reason |
| D0 Beetle Lab adapter | Agent | Done: `push beetle-lab` reproduces the viewer plan's acceptance counts on the real suite ([evidence](../evidence/2026-12-13-beetle-lab-push.md)) |
| D0 Playwright adapter | Agent | Done: `push playwright` builds a bundle from a JSON report's PNG attachments or from snapshot folders, projects mapped to viewport and skin by an optional `beetle-design.playwright.json`; no scans, so every shot is not scanned; no case list (`caseList: false`); listed in **Add project** on Home |
| D0 images with `sharp` | Agent | Done: every image decoded at seal, thumbnails made once ([evidence](../evidence/2026-12-13-image-checks.md)) |
| Hardening: backend HTTP | Agent | Done: socket timeouts and a 64-connection cap, repeated `Host`/`Origin` refused, fixed error sentences |
| Hardening: CI and supply chain | Agent | Done: actions pinned by SHA, images by digest, audit, image scan and SBOMs in `ci/supply-chain`, Dependabot |
| D0 browser sessions | Agent | Done: one session per browser, CSRF on writes, pairing codes for network access ([decision 015](../decisions/015-browser-sessions.md)) |
| Docs site | Agent | Done: `site/` (Starlight) ships in the web image at `/docs/` with a hashed CSP; public build at `/design/docs` |
| D0 revision and image API | Agent | Done: the viewer opens a revision by id or `latest` and loads images and thumbnails by hash, cached for good |
| Release pipeline | Agent | Done (built, not yet run): native amd64 and arm64 candidates, one approval, GHCR images and a draft release made public after anonymous pulls ([release](../system/release.md)) |
| D0 Review screen | Agent | Done: one case at a time beside its board or other skin, case list and keys, surround and size; comments with pins, Resolve and Reopen, Approve and Request changes saved to `review.json`, queue by comment state or section order, first-use guide (`?`), dock pin (`p`), hover labels with key caps |
| D0 Home activity | Agent | Done: uploads in progress and refused ones on Home, with Details and Remove; thumbnails per project; Add project explains push |
| D0 Matrix | Agent | Done: every case as thumbnails, cases down and skin × viewport across, windowed for 20,000 shots, keyboard grid, opens Review; filter card and search kept in the link, with counts; Fit scale with `-` and `=`; the more-viewports fold; the `z` / ⌥ magnifier |
| Review state: `review.json`, `review pull`, `review push` | Agent | Done (backend, contracts, command line): one review per project with `If-Match`, lifecycle rules per role ([decision 016](../decisions/016-one-review-per-project.md)); comments and decisions on the Review screen done; version 2: comments name revisions by id, decisions record the revision and shots they were made on; resolutions name their revision by id (an agent may write the label) and the screen checks a fix against that revision |
| Sample project in the image | Agent | Done: `setup` installs a made-up six-case project through the push checks, once; **Open the sample** on Home; `BEETLE_DESIGN_SAMPLE=off` skips it; a refused sample is a setup warning, not a failure |
| D0 Coverage and Findings | Agent | Done: both list screens (`3`, `4`), windowed for 20,000 shots, each line opens Review; a finding opens with its box drawn. Then: the manifest's optional `caseList` (Beetle Lab `true`, Playwright `false`) decides "No case list in this bundle"; No board lists only listed cases, and none without a case list; `finding=` links use a stable key and say when the finding is gone |
| Accessibility, plus axe and visual CI jobs | Agent | Done: axe (WCAG 2.2 AA, both themes), keyboard paths and screenshots of every screen in `ci/a11y` and `ci/visual`, not required yet; first-run violations fixed ([browser checks](../system/browser-checks.md)) |
| Acceptance run and the 20,000-shot Matrix measurement | Agent | Done: `npm run measure:matrix`; Matrix opens in under half a second and scrolls all 20,000 shots with no frame over 17 ms and at most 104 cells in the DOM ([evidence](../evidence/2026-12-13-matrix-20000.md)) |
| Upload a bundle | Agent | Done: a .zip picked or dropped on Home is read and checked in the page, then sent through the push protocol with the browser session ([decision 017](../decisions/017-browser-zip-upload.md)) |
| Remove a project | Agent | Done: **Remove** on Home asks in a dialog, then deletes the project, its revisions, review and uploads and the blobs nothing else uses; refused while an upload for it is open; a removed sample stays gone |
| Upload batches | Agent | Done: small files several to a request and four requests in flight, for `push` and **Upload a bundle**; the 20,000-shot push went from 519 s to 65 s ([decision 018](../decisions/018-upload-batches.md), [evidence](../evidence/2026-12-13-matrix-20000.md)) |

## Questions for review

| Question | Proposed answer | Where it matters |
| --- | --- | --- |
| Product name | Beetle Design, repository `beetle-design` | README, packages, images |
| How the viewer is delivered | Decided: a Docker Compose installation on port 4570 ([decision 013](../decisions/013-compose-installation.md)) | [Foundations](active/foundations.md) |
| Where review decisions are stored | Decided: in the installation's database, exchanged as `review.json` ([decision 014](../decisions/014-review-state-in-the-installation.md)) | [Review file](active/review-file.md) |
| Is "compare two bundles" in D0 or D1 | D1 | [Roadmap](roadmap.md) |
| Penpot board import | Keep Beetle Lab's existing board export naming; no live Penpot connection in D0 | [Viewer plan](active/viewer.md) |
| Which adapter ships first | Beetle Lab `web/visual` output, then a generic Playwright folder layout | [Viewer plan](active/viewer.md) |
| Beetle Lab integration timing | After D3: run Beetle Design's checks as Beetle Lab engines when Beetle Lab is installed | [Decision 003](../decisions/003-standalone-product.md) |

## Known risks

| Risk | Mitigation |
| --- | --- |
| Large bundles (thousands of screenshots) make the grid slow | Thumbnails generated once at import, virtualised grid, bounded file counts ([viewer limits](active/viewer.md#limits)) |
| Bundles from other tools don't fit the manifest | The manifest is the only input; each tool gets a small adapter that writes it |
| "0 findings" misread as "checked and clean" | The manifest records which shots were scanned; the viewer shows "not scanned" separately |
| Canvas-rendered apps (Flutter web, Compose for web) have no DOM text | Later: accessibility tree or pixel checks; D0 only displays screenshots, so it is unaffected |
