# Imports

`POST /api/v1/imports/{format}` takes a .zip, converts it and publishes it through the
[upload steps](uploads.md). It is the one place the server unpacks an archive (decision 020).
Code: `adapters/http/import-routes.ts`, `application/import-archive.ts`,
`application/staged-imports.ts`, `adapters/imports/`.

## Request

| Part | Rule |
| --- | --- |
| `format` | `bundle` or `playwright`; else 400 `invalid_request` |
| Credentials | As uploads: a token with **upload**, or a session with CSRF |
| Body | `application/zip`, at most 4 GiB; a larger `Content-Length` is 413 before reading, a longer stream is cut off the same way |
| `project` | Optional project id |
| `design` | Optional, with `project`: the design version it was built from, as in [uploads](uploads.md#steps); kept through a staged publish |
| `revision` | Label for `playwright` (1–120 characters), default `import-<UTC time>` such as `import-20261216T044305Z`; refused for `bundle`, which names its own |
| `dryRun=true` | Every check and the conversion; nothing stored. Answers 200 |
| `keep=true` | With `dryRun=true` only: keep the result for a staged publish |

Answer (`import-response.schema.json`): `{ dryRun, upload?, archive, bundle, notes, staged? }`
— archive size and SHA-256, bundle name, revision and counts, the adapter's sentences. A real
import answers 202 with `upload: { id, state }`; Home lists it like any upload.

## Steps

1. **One at a time**: another import in progress answers 409 `import_busy`.
2. **Receive** to `staging/import-<random>/archive.zip`, hashed as it arrives.
3. **Unpack** (`zip.ts`, `unpack.ts`, ported from the page's reader with the same sentences):
   headers checked before inflating; no links, odd paths, case-insensitive duplicates,
   overlaps, encryption or ZIP64; at most 40,001 files, 40 MiB each, 4 GiB in all, no ratio
   over 200:1 above 1 MiB; inflating stops past the declared size and the CRC-32 must match.
   Refusal: 422 `archive_refused`.
4. **Convert** (`convert.ts`): the input is the archive's top, the one folder holding
   `manifest.json`, or the one folder everything sits in. Refusals are 422 `bundle_refused`
   naming archive paths only.
5. **Publish** (`startBundle` in `install-bundle.ts`), reading files 8 MiB at a time.
6. **Clean up**: the folder is removed when the request ends (unless kept) and every
   `staging/import-*` is swept at startup.

## Adapters

- **`bundle`**: a folder with `manifest.json` and the files it names.
- **`playwright`** (decision 025): the JSON report (`results` in the config, else
  `results.json`, else the only report-shaped JSON at the top) and each test's last-try
  attachments, or without a report the `*-snapshots/<name>-<project>-<platform>.png`
  baselines. A case per test (section: first describe, else the spec file); skin = project;
  viewport by PNG width (390 phone, 834 tablet, 1440 desktop, 2560 ultrawide, else
  `<width>px`; `beetle-design.playwright.json` may rename widths or map projects). A screenshot taken
at `deviceScaleFactor` 2 is shown at its real size only when its viewport has the CSS width, so map its
project to a viewport and width (`{"viewport": "desktop", "width": 1440}`); by PNG width alone it counts
as a viewport twice as wide. Several
  attachments at one width are variants. `test.fixme` in every project is a `known-issue`
  case expecting nothing. A failed comparison's `-expected.png` is the shot, `-actual` and
  `-diff` its `evidence`. `accessibility-scan-results` (axe-core JSON, at most 16 MiB) belongs
  to the shot it names or the one attached before it; each `violations[].nodes[]` is a finding
  with selector, snippet, and a `box` from `boundingRect` scaled by
  `testEnvironment.windowWidth`, else `unmeasured` with the reason. The product name is the
  config name, else `project`, else the top folder, else `Playwright`. Refuses duplicate ids,
  non-PNG shots, bad scans, over 100,000 findings and any path leading outside.

## Staged imports

A dry run with `keep=true` answers `staged: { id, expiresAt }` and keeps its folder.
`POST /api/v1/imports/staged/{id}` (owner, no body) publishes it through steps 5 and 6 and
answers 202. The id is single use (then 410 `staged_import_gone`), expires after 15 minutes,
at most three are kept (a fourth drops the oldest), and lives in memory only: after a restart
404 `staged_import_not_found`. The page's **Upload a .zip** uses this for Playwright
output. The page allows one check or publication at a time and requires a staged ID before
publication and an upload ID before switching to progress. After a lost publication response,
check the project's revisions and upload activity before starting another import. Once an ID is
known, **Retry** after a failed status request polls the same upload without publishing again.
