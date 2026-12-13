---
title: Push a Beetle Lab suite
description: Build a bundle from Beetle Lab's screenshot suite, with its case lists, accessibility results and board exports.
sidebar:
  order: 1
---

The `beetle-lab` adapter builds a bundle from Beetle Lab's screenshot suite, the
`web/visual` folder of a Beetle Lab checkout. You do not write a manifest yourself.

```sh
node dist/cli/beetle-design.js push beetle-lab ../beetle-lab/web/visual --to http://127.0.0.1:4570
```

Add board exports with `--boards`:

```sh
node dist/cli/beetle-design.js push beetle-lab ../beetle-lab/web/visual \
  --boards ./board-exports --to http://127.0.0.1:4570
```

## What it reads

| Input                                    | Becomes                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `baselines/<skin>/…/<case>-<viewport>.png` | One shot per file. Each skin folder is a skin.                                            |
| `CASES*.md` lists                        | Cases. `[x]` is captured, `[!]` a known issue, `[ ]` not written yet.                     |
| The Board, note and viewport columns     | The case's board, note and expected viewports (`D P T U`: desktop, phone, tablet, ultrawide). |
| `dist/a11y/raw/*.json`                   | Accessibility scans and their findings.                                                   |
| `--boards <folder>`                      | Board exports, matched by the slug of the Board column.                                   |

## How shots and cases match

- A shot matches a case by its exact id.
- A captured shot whose case is not in any list becomes an `unlisted` case with no
  expected viewports.
- A scan result for a capture with no baseline is counted, then left out.

## Revision label

The revision is the suite's Git commit, with `-dirty` if the folder has local changes.
Give your own label with `--revision <label>`. Outside a Git checkout the label is `local`.

The bundle's time is the newest input file's time. So pushing an unchanged suite again
sends nothing and adds no revision.

Check what the adapter builds before you send it with a [dry run](/guides/dry-run/).
