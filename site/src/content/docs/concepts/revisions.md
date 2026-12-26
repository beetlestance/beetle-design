---
title: Projects and revisions
description: How pushed bundles become projects and revisions, and what Home shows.
sidebar:
  order: 2
---

A **project** is one product under review. It holds screenshots, a live design, or
[both](/guides/design-implementation/), and belongs to one
[organisation](/guides/installation/#organisations). A **revision** is one bundle pushed to it.

- The project id comes from the product name in the manifest: lower case, words joined
  by hyphens. `?project=<id>` on an [import](/reference/api/#import-a-zip), or `--project` on the
  [command line](/guides/command-line/), chooses another.
- The viewer names revisions v1, v2, … in the order they were uploaded. The manifest's
  `product.revision`, for example a Git commit, is its label.
- A revision is published in one step, when every image has been checked. A refused
  bundle adds nothing; Home lists it with the reason until you remove it.
- Pushing the same manifest again adds no revision. The latest one is returned unchanged.
- Old revisions can lose their pictures, while the revision, comments and decisions stay: see
  [old screenshots](/guides/installation/#old-screenshots).

A design has versions of its own: checkpoints that edits make, and named versions (v1, v2, …)
that can be approved and handed off.

## What Home shows

Home shows the projects of one organisation, most recent activity first. Each card has a
picture, the project's name, where its review stands and a progress bar. A design counts screens
and screenshots count states. Search by name, or filter by **Needs you**, **Changes requested**,
**Approved** and **Examples**.

## Counts of a revision

| Count                  | Means                                                                    |
| ---------------------- | ------------------------------------------------------------------------ |
| Cases                  | Cases in the manifest.                                                   |
| Shots                  | Screenshots in the bundle.                                               |
| Expected shots missing | A case expects a skin and viewport that no shot covers.                  |
| Scanned, not scanned   | Shots a tool checked, and shots no tool checked. See [scans](/concepts/scans/). |
| Findings               | Problems the tools reported.                                             |

[Matrix](/guides/matrix/) shows these across its top.
