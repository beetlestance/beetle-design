---
title: Dry run
description: Check an archive and see its counts without publishing anything.
sidebar:
  order: 16
---

Add `dryRun=true` to any import. The installation unpacks the archive, builds the bundle,
checks it and answers `200` with its counts and the adapter's notes. Nothing is stored or
published.

```sh
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @visual.zip 'http://127.0.0.1:4570/api/v1/imports/playwright?dryRun=true'
```

```json
{
  "dryRun": true,
  "bundle": { "product": { "name": "Shop", "revision": "import-20261216T044305Z" }, "cases": 205, "shots": 490, "boards": 0, "files": 493, "bytes": 61000000 },
  "notes": ["205 cases and 490 shots from report.json.", "1 screenshot comparison failed: the expected image is the shot, this run's images its evidence.", "4 cases marked test.fixme: not captured, nothing expected.", "490 shots of 490 scanned: 12 findings, 9 outlined on the screenshot."]
}
```

The Playwright adapter's notes count the cases and shots, failed tests and comparisons,
`test.fixme` cases, the attachments it left out, and the shots scanned with their findings.

A dry run checks the archive, the manifest against its schema and that every named file
exists. It does not decode images. The installation does that on a real import, so an
archive that passes a dry run can still be refused. See [Bundles](/concepts/bundles/).
