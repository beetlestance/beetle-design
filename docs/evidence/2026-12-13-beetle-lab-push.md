# Beetle Lab push, 2026-12-13

Beetle Design commit `f4fc240` from [PR #2](https://github.com/beetlestance/beetle-design/pull/2), before the squash merge. Beetle Lab visual suite
(`web/visual`) at commit `87c6046c`, clean. Boards from the suite's gallery export
(`dist/gallery/img`). Target: a local Docker Compose installation on a laptop.

## Command

```sh
beetle-design push beetle-lab web/visual --boards web/visual/dist/gallery/img \
  --to http://127.0.0.1:4570 --token-file token
```

## Result

| Measure | Value |
| --- | --- |
| Cases | 205: 199 listed (7 known issues), 6 captured but not listed |
| Shots | 490; 6 expected shots missing |
| Scans | 39 shots scanned, 451 not scanned, 0 findings |
| Boards | matched for 163 cases, 141 board files |
| Bundle | 632 files, 91.8 MB |
| Sent | 614 files, 90.0 MB, about 4.4 s |

The unlisted cases are the six `upgrade-check-*` and `upgrade-settings-*` cases. The
viewer plan expected boards for 170 cases; this export folder held fewer board images.

## Pushing again

- After `generatedAt` was changed to the newest input time, one push sent 1 file (the new
  manifest).
- The next push of the same inputs sent 0 files and returned the same revision,
  `79e05da7a38a3f232ee285198af37707`.

Home listed the project with these counts and the browser reported no page errors. The
installation was removed afterwards (`docker compose down -v`).
