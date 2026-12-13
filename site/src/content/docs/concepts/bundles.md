---
title: Bundles
description: What a bundle is, and the checks it passes before it becomes a revision.
sidebar:
  order: 1
---

A bundle is the only way screens get into Beetle Design. It is a folder with a
`manifest.json` and the PNG files the manifest names. Any tool can write one; the
`beetle-lab` adapter builds one from a Beetle Lab screenshot suite.

The manifest says what **should** exist as well as what was captured. Each case lists
the viewports it expects, so the installation can count what is missing.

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

See [Limits](/reference/limits/) for every size and count.
