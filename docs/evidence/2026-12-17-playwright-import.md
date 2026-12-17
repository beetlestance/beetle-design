# Playwright import of the Beetle Lab suite, 2026-12-17

Beetle Design 0.7.1 (release commit `8806854`). Beetle Lab visual suite (`web/visual`) at commit
`e0b660ac`, run in its pinned Playwright container: 400 passed, 6 skipped. Input: the suite's
`dist/report.json` and `dist/results/`, nothing else. Target: a deployed installation reached
over a VPN.

## Command

```sh
tools/release/import.sh <origin> <token file> playwright dist 'project=beetle-lab&revision=e0b660ac'
```

## Result

| Measure | Value |
| --- | --- |
| Archive | 73.4 MB (73,359,558 bytes) |
| Bundle | 513 files, 78.9 MB |
| Cases | 201; 3 marked `test.fixme`, shown as not captured |
| Shots | 512 across 2 skins and 5 viewports; 0 missing |
| Scans | 512 of 512 shots scanned, 0 findings |
| Project | `beetle-lab`, named after its project id |
| Upload to sealed | 4 min 42 s |

A dry run (`dryRun=true`) of the same archive an hour earlier reported the same counts and
published nothing.

## Findings

- The upload link set the time. An earlier attempt at about 40 KB/s was cut off with a 502
  after five minutes; after the link was fixed the same archive took 11 minutes in one try and
  under 5 in the next. `IMPORT_TIMEOUT` (PR #85) lets a slow upload run past 30 minutes.
- Compared with the [beetle-lab format push](2026-12-13-beetle-lab-push.md), no case is
  unlisted and no shot is reported missing: what the suite did not capture is read from
  `test.fixme`, not inferred from a hand-kept list.
