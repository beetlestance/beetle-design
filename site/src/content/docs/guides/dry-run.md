---
title: Dry run
description: Check an archive and see its counts without publishing anything.
sidebar:
  order: 3
---

Add `dryRun=true` to any import. The installation unpacks the archive, builds the bundle,
checks it and answers `200` with its counts and the adapter's notes. Nothing is stored or
published.

```sh
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @visual.zip 'http://127.0.0.1:4570/api/v1/imports/beetle-lab?dryRun=true'
```

```json
{
  "dryRun": true,
  "bundle": { "product": { "name": "Beetle Lab", "revision": "import-20261216T044305Z" }, "cases": 205, "shots": 490, "boards": 0, "files": 491, "bytes": 61000000 },
  "notes": ["205 listed cases (3 known issues), 0 captured cases not listed.", "39 scanned shots from 2 result files.", "No boards folder given; no boards included."]
}
```

The Beetle Lab adapter's notes name cases that are not listed, scan results it left out,
boards it matched and PNG files it skipped. The Playwright adapter notes the attachments
and files it left out, and that no shot was scanned.

A dry run checks the archive, the manifest against its schema and that every named file
exists. It does not decode images. The installation does that on a real import, so an
archive that passes a dry run can still be refused. See [Bundles](/concepts/bundles/).
