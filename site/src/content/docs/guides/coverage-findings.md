---
title: Check coverage and findings
description: See what is missing from a revision and what the scans found, and open any of it in Review.
sidebar:
  order: 8
---

Two list screens sit beside Review and Matrix. Open them with the tabs at the top, or
press `3` for **Coverage** and `4` for **Findings**. The links end in `?view=coverage`
and `?view=findings`, so a reload or a pasted link opens the same screen.

Both screens show groups as blocks. On a wide monitor the blocks sit in up to three
columns; on a laptop, in one. Each heading counts what is in its group.

## Coverage: what is missing

| Group | Lists |
| --- | --- |
| Expected but not captured | Each skin and viewport the case list expected but no shot has |
| Captured but not in the case list | Cases that have shots but no line in the case list |
| Known issues | Cases the case list marks as known issues, with their note |
| Not scanned | Each case with shots that have no scan record, and how many |
| No board | Listed cases with no design board in the bundle; unlisted cases are left out |

A shot without a scan record is **not scanned**. It is never counted as clean. An
empty group says so in words, such as "No known issues" or "Every shot was scanned".
When the bundle has no case list, such as a Playwright run, the first two groups say
"No case list in this bundle" instead of claiming nothing is missing, and No board
lists no case: without a case list, no boards are expected.

## Findings: what the scans found

Findings are grouped by rule. The rule with the worst impact comes first (critical,
serious, moderate, minor), then the rule with the most findings. Inside a rule,
findings follow the case order, so one case's findings sit together. Each line shows
the case, skin and viewport, the message and the impact.

The top line says how many shots were scanned and how many were not. When nothing was
scanned, Findings says so instead of showing an empty, clean-looking list.

## Open a line in Review

Click a line, or move to it and press `Enter`. A Coverage line opens its case; a Not
scanned line opens the case's first unscanned shot. A Findings line opens its
screenshot with the finding's box outlined, when the scan recorded one. Each line is a
link, so you can also copy it or open it in a new tab.

A finding link names the finding by its rule, its shot and the element the scan named
(its selector), not by its place in the list. When the scan named no element, the link
uses the finding's box, rounded to 16 pixels, so a box that moves a few pixels still
matches. If a small move carries the box across a 16-pixel line, the link takes the
finding of the same rule and shot whose box is nearest, within 16 pixels on every edge. The link keeps working in later revisions that still have the same finding. When a
revision no longer has it, the link opens the screenshot and its caption says "The
linked finding is not in this revision".

## Keys

| Key | Does |
| --- | --- |
| `Tab` | Move between groups; each list is one stop |
| `↑` `↓` | Previous / next line in the list |
| `Home` / `End` | First / last line |
| `Page Up` / `Page Down` | Up / down a list's height |
| `Enter` | Open the line in Review |
| `1` to `4` | Review, Matrix, Coverage, Findings |
| `?` | The guide, from the screens step; also the help button beside the screens |

Long lists draw only the lines in view, so a revision with 20,000 shots stays quick.
