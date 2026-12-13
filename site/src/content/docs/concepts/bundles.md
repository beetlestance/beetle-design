---
title: Bundles
description: What a bundle is, and the checks it passes before it becomes a revision.
sidebar:
  order: 1
---

A bundle is the only way screens get into Beetle Design. It is a folder with a
`manifest.json` and the PNG files the manifest names. Any tool can write one; the
`beetle-lab` adapter builds one from a Beetle Lab screenshot suite, and the `playwright`
adapter from a Playwright test run.

The manifest says what **should** exist as well as what was captured. Each case lists
the viewports it expects, so the installation can count what is missing.

`caseList` says whether the bundle was made from a case list: a written list of the
cases that should exist. A Beetle Lab bundle has one (its `CASES*.md` files); a
Playwright run does not, because its cases are just the tests that ran. Without a case
list, Coverage says "No case list in this bundle" instead of claiming nothing is missing.

## Checks

Bundles are untrusted input. The installation checks each one in three stages and
refuses the whole bundle at the first problem. It never keeps part of a bundle.

1. **When the upload starts.** The file list must include `manifest.json`, paths must stay
   inside the bundle, and no file may be over its size limit.
2. **At the seal.** The manifest must match its schema. Every shot and board file must have
   been sent, shot hashes must match, ids must be unique, and no unnamed file may be sent.
   Every image must have a PNG header no larger than 16,384 px per side, and each shot must
   have the size the manifest gives.
3. **While decoding.** Every pixel of every image is read with libvips. Any decoder error, or
   an image over 16,384 × 16,384 pixels, refuses the bundle.

Each refusal is a sentence that names the file and the value found.

Decoding also makes one small WebP thumbnail for each image. An image that was decoded
for an earlier revision is not decoded again.

## Upload a .zip

**Upload a bundle** on Home reads a .zip in the browser and sends its files through the
same checks as a push; the installation never unpacks an archive. Before anything is sent
the page refuses an archive that:

- is encrypted, split, ZIP64, or packed with a method other than deflate or none;
- has a symbolic link or any entry that is not a regular file or folder;
- has an absolute path, a drive letter, a backslash, a control character, or an empty,
  `.` or `..` part in a path;
- has a name twice (in any letter case), or a file where a folder of that name is;
- has entries whose names disagree or whose bytes overlap, or a damaged entry;
- has an empty file, a file over 40 MiB, more than 40,001 files, over 4 GiB in all, or a
  file that unpacks to over 200 times its packed size.

`__MACOSX/` folders and `.DS_Store` files that some tools add are skipped. Push a ZIP64
archive or a bundle over 4 GiB with the command line.

See [Limits](/reference/limits/) for every size and count.
