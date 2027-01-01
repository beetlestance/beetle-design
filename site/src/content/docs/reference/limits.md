---
title: Limits
description: The fixed sizes, counts and times the installation enforces.
sidebar:
  order: 4
---

The installation refuses the whole bundle, or the whole design change, when it breaks a limit.
It never keeps part of one.

## Bundle files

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
when the next upload starts, or by the daily cleanup.

## Imports

| Limit                                  | Value  |
| -------------------------------------- | ------ |
| .zip body                              | 4 GiB, also unpacked |
| Imports running at once                | 1      |
| A checked import can be published for  | 15 minutes; at most 3 are kept |

## Designs

| Limit                                     | Value   |
| ----------------------------------------- | ------- |
| Files in a design                         | 4,000   |
| States of one screen                      | 400     |
| One file                                  | 512 KiB, UTF-8 |
| All files together                        | 8 MiB   |
| Components inside components              | 8 deep  |
| Components placed on one screen           | 2,000   |
| Rows a list draws                         | 1,000   |
| Open directions                           | 4       |
| Creating a design, request body           | 12 MiB (1 MiB over MCP) |

## Reviews, tokens and retention

| Limit                                   | Value  |
| --------------------------------------- | ------ |
| Characters in a comment or fix note     | 4,000  |
| Comments on a review, design or direction | 50,000 |
| Live tokens per person                  | 50     |
| Token lifetime                          | 90 days unless chosen, 365 at most; 30 days from a browser sign-in of an agent |
| Browser session                         | 8 hours |
| Versions of screenshots that keep pictures | newest 20 or all; see [old screenshots](/guides/installation/#old-screenshots) |
| Audit list kept                         | 180 days (30 to 730) |
