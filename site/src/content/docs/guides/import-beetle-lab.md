---
title: Import a Beetle Lab suite
description: Build a bundle from Beetle Lab's screenshot suite, with its case lists, accessibility results and board exports.
sidebar:
  order: 1
---

The `beetle-lab` adapter builds a bundle from Beetle Lab's screenshot suite, the
`web/visual` folder of a Beetle Lab checkout. You do not write a manifest yourself.

Zip the folder's contents and send them to the `beetle-lab` import:

```sh
cd ../beetle-lab/web/visual && zip -qr /tmp/visual.zip baselines dist/a11y CASES*.md && cd -
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @/tmp/visual.zip \
  "http://127.0.0.1:4570/api/v1/imports/beetle-lab?revision=$(git -C ../beetle-lab rev-parse --short HEAD)"
```

To add board exports, put their folder in the same archive and name it with `boards`:

```sh
zip -qr /tmp/visual.zip board-exports
curl … 'http://127.0.0.1:4570/api/v1/imports/beetle-lab?boards=board-exports&revision=1f2e3d4'
```

## What it reads

| Input                                    | Becomes                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `baselines/<skin>/…/<case>-<viewport>.png` | One shot per file. Each skin folder is a skin.                                            |
| `CASES*.md` lists                        | Cases. `[x]` is captured, `[!]` a known issue, `[ ]` not written yet.                     |
| The Board, note and viewport columns     | The case's board, note and expected viewports (`D P T U`: desktop, phone, tablet, ultrawide). |
| `dist/a11y/raw/*.json`                   | Accessibility scans and their findings.                                                   |
| `boards=<folder in the archive>`         | Board exports, matched by the slug of the Board column.                                   |

## How shots and cases match

- A shot matches a case by its exact id.
- A captured shot whose case is not in any list becomes an `unlisted` case with no
  expected viewports.
- A scan result for a capture with no baseline is counted, then left out.

## Revision label

The server has no Git, so give the label with `revision=<label>`, for example the suite's
commit. Without it the label is `import-` and the time in UTC, such as
`import-20261216T044305Z`.

Check what the adapter builds before it is published with a [dry run](/guides/dry-run/).
