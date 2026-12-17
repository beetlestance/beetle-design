---
title: Import a Playwright run
description: Build a bundle from a Playwright project's screenshots, from its JSON report or its snapshot folders.
sidebar:
  order: 2
---

The `playwright` adapter builds a bundle from the screenshots of a Playwright test run.
You do not write a manifest yourself. Zip your Playwright project's report and
screenshots, then send them to the `playwright` import:

```sh
cd my-app && zip -qr ../my-app.zip results.json test-results beetle-design.playwright.json && cd ..
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @my-app.zip 'http://127.0.0.1:4570/api/v1/imports/playwright?revision=1f2e3d4'
```

For snapshot folders, zip the spec folders with their `-snapshots/` folders instead.

It reads one of two inputs, in this order:

1. **The JSON report**: `results.json`, or the only JSON report at the folder's top (such as
   `report.json`). Use this when your tests attach
   screenshots: `screenshot: 'on'`, or `testInfo.attach()` with a PNG file.
2. **Snapshot folders**, when there is no report. These are the baselines that
   `toHaveScreenshot()` and `toMatchSnapshot()` keep beside each spec file.

## The JSON report

Write the report into the project folder. A report written in a container or on CI may
record absolute attachment paths; the import finds them below the folder you send, so an
archive of just the output folder (for example `dist/` with `report.json` and `results/`)
works:

```sh
PLAYWRIGHT_JSON_OUTPUT_NAME=results.json npx playwright test --reporter=json
```

| In the report                         | Becomes                                                       |
| ------------------------------------- | ------------------------------------------------------------- |
| `describe` titles, then the test title | The case. Its id is the titles as slugs joined by dots (`checkout.empty-cart`). |
| The top `describe`, or else the spec file | The case's section.                                        |
| The project name                      | The shot's viewport and skin (see below).                     |
| A PNG attachment named `screenshot`   | The test's shot.                                              |
| Any other PNG attachment              | A variant of the shot, named after the attachment.           |
| Projects a test ran in                | The case's expected viewports, so a run without a shot counts as missing. |
| A failed last try                     | A case note: `Failed in phone.`                               |

Only the last try of each test is read. A skipped test is not a case. A test with no
PNG attachment is left out. The adapter leaves out, and counts in its notes, the
`-expected` and `-diff` images of screenshot comparisons (the `-actual` image is kept),
JPEG screenshots, and PNG attachments stored inside the report rather than as files.

A report written on another machine works too. Attachment paths that start with the
folder of the report's `playwright.config` are looked up in the archive instead.

## Snapshot folders

Without `results.json`, the adapter reads every `<spec file>-snapshots/` folder. Each
file must be named the way Playwright names it by default:
`<name>-<project>-<platform>.png`, for example `home-Mobile-Safari-linux.png`.

- The case is the snapshot name; its section is the spec file.
- The project part must be a known project: one in your config, or without one
  `chromium`, `firefox`, `webkit`, `Mobile Chrome` or `Mobile Safari`.
- Files that are not PNG, such as ARIA snapshots, are left out.
- Snapshots of one name and project on two platforms are the same shot and are
  refused. Set `"platform"` in the config to keep one.

## Projects, viewports and skins

Without a config, each project is its own viewport, named after the project, in one
skin called `default`. To say what each project stands for, add
`beetle-design.playwright.json` to the folder:

```json
{
  "product": "Shop",
  "projects": {
    "Desktop Light": { "viewport": "desktop", "skin": "light" },
    "Phone Dark": { "viewport": "phone", "skin": "dark", "width": 390 }
  }
}
```

| Key        | Means                                                                        |
| ---------- | ---------------------------------------------------------------------------- |
| `product`  | The product name. Default: the archive's top folder name, else `Playwright`. |
| `projects` | Project name → `viewport`, `skin` and an optional CSS `width`. With this map, every project must be in it. Use `""` for an unnamed project. |
| `results`  | The report's path inside the folder. Default: `results.json`, else the only JSON report at the top. |
| `platform` | Snapshot folders only: `linux`, `darwin` or `win32`.                         |

A viewport's width is the `width` you give, else 1440 for `desktop`, 390 for `phone`,
834 for `tablet` and 2560 for `ultrawide`, else the widest screenshot's pixel width.

## What it refuses

The archive is untrusted. The adapter stops with a sentence that names the problem when:

- a project has no entry in `projects`;
- two screenshots become the same shot (same case, skin, viewport and variant);
- two different tests become the same case id;
- a screenshot is not a PNG file, or an attachment is missing;
- a path leads outside the archive (archives with links are refused when unpacked);
- the config has an unknown key or a value of the wrong kind.

## Scans and revision

The adapter adds no accessibility scans, so every shot shows as not scanned, never as
clean. A run has no case list either: its cases are the tests that ran, so the manifest
says `"caseList": false` and Coverage says "No case list in this bundle" rather than
claiming nothing is missing. Give the revision label with
`revision=<label>`, for example your commit; without it the label is `import-` and the
time in UTC.

Check what the adapter builds before it is published with a [dry run](/guides/dry-run/).
