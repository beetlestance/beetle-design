---
title: Command line
description: Every option of beetle-design push, its exit codes and what it prints.
sidebar:
  order: 1
---

`beetle-design` is built from the source with `npm run build:cli` into one file,
`dist/cli/beetle-design.js`. Run it with Node.js 24.12 or later.

```text
beetle-design push bundle <folder> --to <url> [--project <id>]
beetle-design push beetle-lab <web/visual folder> --to <url> [--boards <folder>] [--revision <label>] [--project <id>]
beetle-design push playwright <folder> --to <url> [--revision <label>] [--project <id>]
beetle-design review pull --to <url> --project <id> [--revision <id>] [--file <path>]
beetle-design review push --to <url> --project <id> [--revision <id>] [--file <path>]
```

## Adapters

| Adapter      | Reads                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------- |
| `bundle`     | A folder with `manifest.json` and the files it names. See [Push a bundle folder](/guides/push-bundle/). |
| `beetle-lab` | Beetle Lab's `web/visual` folder. See [Push a Beetle Lab suite](/guides/push-beetle-lab/). |
| `playwright` | A Playwright project's JSON report or snapshot folders. See [Push a Playwright run](/guides/push-playwright/). |

## Options

| Option               | Does                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------- |
| `--to <url>`         | The installation's address, for example `http://127.0.0.1:4570`. Needed unless `--dry-run`. |
| `--project <id>`     | The project to add the revision to. Default: made from the product name.               |
| `--dry-run`          | Build and check the bundle, print its counts, send nothing.                            |
| `--token-file <f>`   | Read the push token from a file instead of `BEETLE_DESIGN_TOKEN`.                      |
| `--boards <folder>`  | `beetle-lab` only: a folder of board exports.                                          |
| `--revision <label>` | `beetle-lab` and `playwright`: the revision label. Default: the folder's Git commit.   |
| `--file <path>`      | `review` only: where `review.json` is. Default: `./review.json`. The `ETag` is kept in `<path>.etag`. |
| `--revision <id>`    | `review` only: a revision id or `latest` (the default).                                |
| `--help`             | Print the usage.                                                                       |

## Environment

| Variable              | Does                                                 |
| --------------------- | ---------------------------------------------------- |
| `BEETLE_DESIGN_TOKEN` | The push token, when `--token-file` is not given. |

## What it does

1. Builds the bundle and checks the manifest and that every named file exists.
2. Hashes every file with SHA-256.
3. Starts an upload and sends only the files the installation does not have yet: files up to
   1 MiB several to a request, larger ones in chunks, four requests at a time.
4. Seals the upload, then asks once a second how the image checks are going.
5. Prints the published revision's counts, or the reason it was refused.

A missing answer, a server error or a 429 answer is tried again, up to three tries in all.
Every answer is checked against the API's schemas.

## Review

`review pull` writes the project's `review.json` and its `ETag`, then prints the number of
cases and comments, and how many are open or reopened. `review push` checks the file against
the schema, sends it with that `ETag`, and on success writes back what the installation
stored. If the review changed after the pull, or the file changes something an agent may
not, it prints `Refused (<code>):` with what to do, saves nothing and exits 1. See
[Resolve review comments](/guides/resolve-review-comments/).

## Exit codes

| Code | Means                                                                       |
| ---- | --------------------------------------------------------------------------- |
| `0`  | Published, dry run done, review pulled or pushed, or `--help`.              |
| `1`  | Refused or failed. It prints `Refused (<code>): <reason>` or `Failed: <reason>`. |
| `2`  | Wrong usage: unknown adapter, missing folder, `--to` or `--project`.        |
