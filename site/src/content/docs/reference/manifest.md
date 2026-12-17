---
title: Bundle manifest
description: Every field of manifest.json, version 1, with its type and limits.
sidebar:
  order: 3
---

`manifest.json` describes one bundle: every case, shot, scan, finding and board of one
product revision. Its JSON Schema is
[`bundle-manifest.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/bundle-manifest.schema.json).
Unknown fields are refused. Every top-level field but `caseList` is required, even when its
list is empty.

## Shared types

| Type   | Rule                                                                                         |
| ------ | -------------------------------------------------------------------------------------------- |
| id     | 1 to 200 characters: letters, digits, `.`, `_`, `:` and `-`, starting with a letter or digit. |
| label  | Text, 1 to 200 characters.                                                                   |
| path   | Relative to the bundle folder, at most 1,024 characters. No leading `/`, no `\`, no empty, `.` or `..` part. Letters, digits and `._@+-/`. |
| pixels | Whole number from 1 to 16,384.                                                               |
| sha256 | 64 lower-case hex characters.                                                                |

## Top level

| Field       | Type                 | Notes                          |
| ----------- | -------------------- | ------------------------------ |
| `version`   | `1`                  | Always 1.                      |
| `product`   | object               | See below.                     |
| `caseList`  | `true` or `false`    | Optional. Whether a case list says which cases should exist. Left out, it is `true` when any case is not `unlisted`. |
| `skins`     | list of 1 to 32      | `{ id, label }`                |
| `viewports` | list of 1 to 32      | `{ id, label, width }`; `width` in pixels, 1 to 16,384. |
| `cases`     | list of up to 20,000 | See below.                     |
| `shots`     | list of up to 20,000 | See below.                     |
| `scans`     | list of up to 100,000 | See below.                    |
| `findings`  | list of up to 100,000 | See below.                    |
| `boards`    | list of up to 20,000 | See below.                     |

## product

| Field         | Type      | Notes                                                  |
| ------------- | --------- | ------------------------------------------------------ |
| `name`        | text      | 1 to 120 characters. The project id is made from it.   |
| `revision`    | text      | 1 to 120 characters. Shown as the revision's label.    |
| `generatedAt` | date-time | When the bundle was made, for example `2026-12-13T05:00:00Z`. |
| `generator`   | text      | 1 to 200 characters. The tool and version that made it. |

## cases

A case is one state of one screen that should be captured.

| Field               | Type          | Notes                                                       |
| ------------------- | ------------- | ----------------------------------------------------------- |
| `id`                | id            | Unique among cases.                                         |
| `section`           | label         | The group the case belongs to.                              |
| `title`             | label         |                                                             |
| `status`            | enum          | `captured`, `known-issue`, `not-written` or `unlisted`.     |
| `expectedViewports` | list of ids   | Up to 32. Each expected skin is expected at each of these viewports. |
| `expectedSkins`     | list of ids   | Optional, up to 32. The skins the case is expected in; left out, every skin. A skin it leaves out reads "not captured". |
| `board`             | text          | Optional, up to 200 characters. The design board's name.    |
| `note`              | text          | Optional, up to 2,000 characters. A `known-issue` case with no shots shows it as "Not captured: <note>". |

## shots

A shot is one screenshot of one case, in one skin, at one viewport.

| Field      | Type   | Notes                                       |
| ---------- | ------ | ------------------------------------------- |
| `id`       | id     | Unique among shots.                         |
| `case`     | id     | The case it shows.                          |
| `variant`  | text   | Up to 80 characters; may be empty.          |
| `skin`     | id     |                                             |
| `viewport` | id     |                                             |
| `file`     | path   | A PNG file in the bundle.                   |
| `width`    | pixels | Must match the image.                       |
| `height`   | pixels | Must match the image.                       |
| `sha256`   | sha256 | Must match the file.                        |
| `evidence` | object | Optional `{ actual, diff }`, PNG paths in the bundle: a screenshot comparison that failed in the run, where `file` is the expected image. |

## scans

One entry for each shot a tool checked, with or without findings.

| Field  | Type  | Notes                                 |
| ------ | ----- | ------------------------------------- |
| `shot` | id    | The shot that was scanned.            |
| `tool` | label | For example `axe-core 4.10`.          |

## findings

| Field      | Type   | Notes                                                       |
| ---------- | ------ | ----------------------------------------------------------- |
| `shot`     | id     |                                                             |
| `tool`     | label  |                                                             |
| `rule`     | text   | 1 to 120 characters.                                        |
| `impact`   | enum   | `critical`, `serious`, `moderate` or `minor`.               |
| `message`  | text   | 1 to 2,000 characters.                                      |
| `selector` | text   | Optional, up to 2,000 characters.                           |
| `snippet`  | text   | Optional, up to 2,000 characters: the element's HTML.       |
| `box`      | object | Optional `{ x, y, width, height }` in pixels of the shot.   |
| `unmeasured` | text | Optional, up to 200 characters: why the finding has no box. |

A finding's rule, shot and box make its key in links, so a link to a finding still opens
it in a later revision that has the same finding.

## boards

A board is a design export for a case at one viewport.

| Field      | Type | Notes                     |
| ---------- | ---- | ------------------------- |
| `case`     | id   |                           |
| `viewport` | id   |                           |
| `file`     | path | A PNG file in the bundle. |
