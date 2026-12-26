---
title: Not scanned is not clean
description: Why Beetle Design always shows how many shots no tool checked.
sidebar:
  order: 4
---

"0 findings" can mean two things: a tool checked every shot and found nothing, or no tool
checked anything. Beetle Design keeps these apart.

The manifest has two lists:

- `scans` names every shot a tool checked, with or without findings.
- `findings` lists the problems the tools reported.

A shot with no `scans` entry is **not scanned**. It is never counted as clean.

[Matrix](/guides/matrix/) shows how many shots were scanned out of all of them, next to the
count of findings, and [Checks](/guides/coverage-findings/) marks what was not scanned. A
revision with no scans shows none of its shots as scanned, even when it has no findings.

The same rule applies to missing shots. A case that expects a viewport no shot covers is
counted as an **expected shot missing**, not left out.

When you write a bundle, add a `scans` entry for every shot your tool checked, including
the shots where it found nothing. See the [manifest reference](/reference/manifest/).
