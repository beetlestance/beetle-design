---
title: Import a Playwright run
description: Build a bundle from what a Playwright run already writes, its JSON report and attachments, with axe-core findings.
sidebar:
  order: 2
---

The `playwright` adapter builds a bundle from a Playwright run's own output: the JSON report and
the files its tests attached. You keep no case list and write no manifest. Cases, skins,
viewports, missing shots and accessibility findings all come from the report.

## Set up the suite

Add Playwright's JSON reporter, so the run writes `report.json` beside its output folder:

```ts
// playwright.config.ts
export default defineConfig({
  outputDir: './dist/results',
  reporter: [['list'], ['json', { outputFile: './dist/report.json' }]],
});
```

A passing `toHaveScreenshot()` leaves nothing in the report, so attach each screenshot once its
comparison passes. Playwright resolves the suite's own `snapshotPathTemplate` and copies the file
into the output folder. The same helper can scan the page with
[`@axe-core/playwright`](https://playwright.dev/docs/accessibility-testing) right after:

```ts
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';

/** Compares a full-page screenshot, attaches it, then attaches an axe-core scan of the same page. */
export async function capture(page: Page, testInfo: TestInfo, name: string) {
  await expect(page).toHaveScreenshot(name, { fullPage: true });
  await testInfo.attach(name, {
    path: testInfo.snapshotPath(name, { kind: 'screenshot' }),
    contentType: 'image/png',
  });
  const results = await new AxeBuilder({ page }).analyze();
  for (const node of results.violations.flatMap((v) => v.nodes)) {
    const [selector] = node.target;
    if (node.target.length !== 1 || typeof selector !== 'string') continue;
    // The node's rectangle in page pixels, measured on the page the screenshot shows.
    Object.assign(node, {
      boundingRect: await page
        .locator(selector)
        .first()
        .evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
        }, undefined, { timeout: 1000 })
        .catch(() => undefined),
    });
  }
  await testInfo.attach('accessibility-scan-results', {
    body: JSON.stringify({ ...results, shot: name }),
    contentType: 'application/json',
  });
}
```

Call it as `await capture(page, testInfo, 'cart.png')`. Mark a screen you cannot capture yet with
`test.fixme(true, 'pairing codes do not expire yet')`.

## From Home

On Home, **Upload screenshots** (on the first-run card or in **Add project**) takes the same .zip.
The page reads only the archive's list of files: one with `report.json`, `results.json` or a
`*-snapshots` folder opens **Import Playwright output**; one with `manifest.json` is uploaded as a
bundle; anything else is refused at once and nothing is sent.

1. **Project** is the file name made a project id (`visual dist (2).zip` becomes
   `visual-dist-2`). **Revision** is `import-` and the time in UTC; put your commit or build label
   there if you have one.
2. **Check** sends the archive once and shows the cases, shots and the notes a dry run gives.
   Nothing is published. You can still change a field, but then **Check** again.
3. **Import** publishes what was checked without sending the file again, so a large run over a
   slow link is uploaded once. The upload appears under **Uploads** with its image checks, then
   the project with its revision.

A refusal keeps the dialog open with its sentence. A check can be imported once, within 15
minutes; after that, or after a restart, **Import** says to check again. Viewers do not see
**Upload screenshots**.

## Import with curl

Run the suite, zip the folder that holds `report.json` and the output folder, and send it:

```sh
npx playwright test
(cd dist && zip -qr ../visual.zip report.json results)
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @visual.zip 'http://127.0.0.1:4570/api/v1/imports/playwright?revision=1f2e3d4'
```

The report is `results.json`, else the only JSON report at the archive's top. A report written
in a container or on CI records absolute attachment paths; the import finds them below the
folder you send. Check the result first with a [dry run](/guides/dry-run/).

## What the report becomes

| In the report | Becomes |
| --- | --- |
| A test: `describe` titles, then its title | A case. Its id is the titles as slugs joined by dots (`checkout.empty-cart`). |
| The first `describe` title, else the spec file | The case's section. |
| The project | The skin. |
| A PNG attachment | A shot. Its width names the viewport: 390 phone, 834 tablet, 1440 desktop, 2560 ultrawide, any other `1,280 px`. |
| Several PNG attachments of one test at one width | Variants of the case, named after the attachments. |
| A screenshot one project has and another lacks | "Missing in dark · light has it". |
| `test.fixme(…, 'reason')` in every project | A case with nothing expected: "Not captured: reason". |
| `test.skip` or `test.fixme` in some projects only | Nothing expected in those skins: their cells read "not captured", never missing. |
| `<name>-expected.png`, `-actual.png`, `-diff.png` of a failed comparison | The expected image is the shot; this run's actual and diff are its evidence, shown by Review's comparison modes. |
| `accessibility-scan-results` | Findings for the screenshot attached just before it, or the one its `shot` names. |

Only the last try of each test is read. A plain `test.skip` expects nothing. JPEG screenshots and
PNG attachments stored inside the report are left out and counted in the notes.

## Accessibility scans

The attachment is axe-core's results as JSON, up to 16 MiB. The adapter reads:

| Field | Becomes |
| --- | --- |
| `violations[].id` | The finding's rule. |
| `violations[].nodes[]` | One finding each. |
| `nodes[].impact`, else the violation's | Its impact. |
| `nodes[].failureSummary`, else `help` | Its message. |
| `nodes[].target` | Its selector. |
| `nodes[].html` | Its HTML snippet, up to 2,000 characters. |
| `nodes[].boundingRect` `{ x, y, width, height }` (or `left`, `top`) | Its box, in page pixels; scaled to the image by `testEnvironment.windowWidth`. |
| `testEngine.version` | The tool, for example `axe-core 4.10.3`. |
| `shot` | Optional: the screenshot's attachment name. |

A scan with no violations still counts its shot as scanned. A shot without a scan is "not
scanned", never clean. A node without a rectangle, or with one outside the image, keeps its
finding without a box and says why: "Not measured on the screenshot". A rectangle partly outside
is cut to the image. Passes and inapplicable rules are not stored.

## Names and viewports

`beetle-design.playwright.json` at the archive's top is optional:

```json
{
  "product": "Shop",
  "viewports": { "1280": "laptop" },
  "projects": { "Mobile Safari": { "viewport": "phone", "skin": "light" } }
}
```

| Key | Means |
| --- | --- |
| `product` | The product name. Default: the archive's top folder name, else `Playwright`. |
| `viewports` | Screenshot width → viewport name. |
| `projects` | Project name → `skin`, `viewport` and an optional CSS `width`, for projects that are devices rather than skins. A project mapped to a viewport expects that viewport of every test it ran. |
| `results` | The report's path inside the archive. |
| `platform` | Snapshot folders only: `linux`, `darwin` or `win32`. |

## Snapshot folders

Without a report, the adapter reads every `<spec file>-snapshots/` folder, named the way
Playwright names them by default: `<name>-<project>-<platform>.png`. The case is the snapshot
name, its section the spec file. The project must be in `projects`, else one of `chromium`,
`firefox`, `webkit`, `Mobile Chrome` and `Mobile Safari`. Snapshot folders carry no scans, no
fixme and no failed comparisons.

## What it refuses

The archive is untrusted. The adapter stops with a sentence that names the problem when two
screenshots become the same shot, two tests become the same case id, a screenshot is not a PNG
or is missing, a path leads outside the archive, a scan is not JSON, is over 16 MiB or has no
`violations` list, the scans hold more than 100,000 findings, or the config has an unknown key
or a value of the wrong kind.

The revision label is `revision=<label>`, for example your commit; without it the label is
`import-` and the time in UTC.
