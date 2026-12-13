---
title: Dry run
description: Build and check a bundle and print its counts without sending anything.
sidebar:
  order: 3
---

Add `--dry-run` to any push. The command builds the bundle, checks it, prints its counts
and sends nothing. It needs no `--to` and no push token.

```sh
node dist/cli/beetle-design.js push beetle-lab ../beetle-lab/web/visual --dry-run
```

```text
Bundle Beetle Lab 9a8b7c6: 205 cases, 490 shots, 0 boards; 491 files, 61.0 MB.
205 listed cases (3 known issues), 0 captured cases not listed.
39 scanned shots from 2 result files.
No board folder given (--boards); no boards included.
Dry run: nothing was sent.
```

The Beetle Lab adapter prints notes after the first line: cases that are not listed,
scan results it left out, boards it matched and PNG files it skipped. The Playwright
adapter notes the attachments and files it left out, and that no shot was scanned.

A dry run checks the manifest against its schema and that every named file exists.
It does not decode images. The installation does that when you push, so a bundle that
passes a dry run can still be refused. See [Bundles](/concepts/bundles/).
