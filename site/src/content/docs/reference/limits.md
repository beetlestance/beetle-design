---
title: Limits
description: Every fixed size, count and time the installation enforces on a bundle.
sidebar:
  order: 4
---

The installation refuses the whole bundle when it breaks a limit. It never keeps part of one.

## Files

| Limit                       | Value                          |
| --------------------------- | ------------------------------ |
| `manifest.json`             | 16 MiB                         |
| One image file              | 40 MiB                         |
| Files in one upload         | 40,001 (`manifest.json` plus 40,000) |
| Image side                  | 16,384 px                      |
| Image area                  | 16,384 × 16,384 pixels         |
| Image format                | PNG                            |
| Path length                 | 1,024 characters               |

## Manifest

| Limit                         | Value  |
| ----------------------------- | ------ |
| Skins                         | 1 to 32 |
| Viewports                     | 1 to 32 |
| Cases, shots, boards          | 20,000 each |
| Scans, findings               | 100,000 each |
| Ids                           | 200 characters |

All of the manifest's limits are in the [manifest reference](/reference/manifest/).

## Uploads

| Limit                              | Value     |
| ---------------------------------- | --------- |
| Chunk size                         | 8 MiB     |
| An open upload is kept for         | 24 hours  |
| Thumbnail box                      | 480 × 4,096 px, WebP |

An open upload older than 24 hours is refused, and its partly sent files are deleted
when the next upload starts.
