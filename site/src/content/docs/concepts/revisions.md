---
title: Projects and revisions
description: How pushed bundles become projects and revisions, and what Home counts.
sidebar:
  order: 2
---

A **project** is one product under review. A **revision** is one bundle pushed to it.

- The project id comes from the product name in the manifest: lower case, words joined
  by hyphens. `--project <id>` chooses another.
- The revision's label is the manifest's `product.revision`, for example a Git commit.
- A revision is published in one step, when every image has been checked. A refused
  bundle adds nothing; Home lists it with the reason until you remove it.
- Pushing the same manifest again adds no revision. The latest one is returned unchanged.

## What Home counts

Home shows each project's latest revision:

| Count                  | Means                                                                    |
| ---------------------- | ------------------------------------------------------------------------ |
| Cases                  | Cases in the manifest.                                                   |
| Shots                  | Screenshots in the bundle.                                               |
| Expected shots missing | A case expects a skin and viewport that no shot covers.                  |
| Scanned, not scanned   | Shots a tool checked, and shots no tool checked. See [scans](/concepts/scans/). |
| Findings               | Problems the tools reported.                                             |

Projects with the most recent activity come first. Each row shows thumbnails of the
first shot of the first three cases.
