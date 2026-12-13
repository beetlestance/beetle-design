---
title: Review cases
description: Open a project and look at each case at full size, by keyboard or mouse.
sidebar:
  order: 6
---

Click a project's name on Home to open its **Review** screen. It shows the latest
revision, one case at a time. The link has the case and shot in it, so a reload or
a pasted link opens the same view.

## What you see

- **Top left:** Home, the project, its revision label and when it arrived, then the
  case. Click the case, or press `i`, for its section, note, board and every problem.
- **Top middle:** the screens: Review, [Matrix](/guides/matrix/),
  [Coverage and Findings](/guides/coverage-findings/) (`1` to `4`).
- **Top right:** previous case, the position ("1 / 205") and next case. Click the
  position, or press `l`, for **All cases** with the revision's counts.
- **Bottom:** the view dock. Pick the skin, viewport and variant, the comparison
  (with board, alone, or both skins), the size (fit, width or 1:1) and the surround.

Cases with problems come first: findings, known issues, missing shots and cases not
in the case list. The rest follow in section order.

Each image shows its thumbnail until the full image arrives. A caption above it says
which skin and viewport it is, and whether the shot was scanned. A shot that was not
scanned says **not scanned**: that is not the same as clean.

Opened from Findings, the finding's box is outlined on the screenshot, and the caption
names its rule. Other findings with a box on the same shot get a fainter outline.

## Keys

| Key | Does |
| --- | --- |
| `j` or `→` | Next case |
| `k` or `←` | Previous case |
| `s` / `v` | Next skin / next viewport of this shot |
| `b` | Next comparison |
| `g` | Next surround: dark, mid grey, light |
| `l` | All cases; `↑` `↓` `Home` `End` move in the list |
| `i` | Case details |
| `f` | Focus mode: the screenshot only |
| `2` | Matrix: every case at once |
| `3` / `4` | Coverage / Findings |
| `Escape` | Close panels and leave focus mode |

Your surround, size and comparison are remembered in this browser.

## When something is wrong

- **No screenshot for this case** lists the skins and viewports the case list expected.
- **Image could not be read** names the file. The rest of the screen still works.
- **Nothing to review**: the project or revision does not exist. Check the link.
- **Beetle Design is not answering**: press **Retry** once the installation is back.

Comments and decisions are not built yet.
