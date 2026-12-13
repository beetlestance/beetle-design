---
title: Push a bundle folder
description: Write a manifest.json for screenshots from any tool, then push the folder.
sidebar:
  order: 2
---

Any tool can make a bundle. A bundle is a folder with a `manifest.json` and the image
files it names. Paths in the manifest are relative to that folder.

```text
my-bundle/
  manifest.json
  shots/dark/home-desktop.png
  shots/dark/home-phone.png
```

## A small manifest

```json
{
  "version": 1,
  "product": {
    "name": "Shop app",
    "revision": "1f2e3d4",
    "generatedAt": "2026-12-13T05:00:00Z",
    "generator": "my-screenshot-script 1.0"
  },
  "skins": [{ "id": "dark", "label": "Dark" }],
  "viewports": [
    { "id": "desktop", "label": "Desktop", "width": 1440 },
    { "id": "phone", "label": "Phone", "width": 390 }
  ],
  "cases": [
    {
      "id": "home",
      "section": "Home",
      "title": "Home with projects",
      "status": "captured",
      "expectedViewports": ["desktop", "phone"]
    }
  ],
  "shots": [
    {
      "id": "home-dark-desktop",
      "case": "home",
      "variant": "",
      "skin": "dark",
      "viewport": "desktop",
      "file": "shots/dark/home-desktop.png",
      "width": 1440,
      "height": 900,
      "sha256": "<64 lower-case hex characters>"
    }
  ],
  "scans": [],
  "findings": [],
  "boards": []
}
```

This case expects a phone shot that is not in the bundle, so Home counts one expected
shot missing. Every field is described in the [manifest reference](/reference/manifest/).

## Push it

```sh
node dist/cli/beetle-design.js push bundle ./my-bundle --to http://127.0.0.1:4570
```

Before it sends anything, the command checks the manifest against its schema and checks
that every file it names exists. The installation then checks again, more deeply: see
[Bundles](/concepts/bundles/).

## Rules that refuse a bundle

- Shots and boards must be PNG files. Each shot's `width` and `height` must match its image.
- Each `sha256` must be the SHA-256 of the file, in lower-case hex.
- Shot ids and case ids must be unique.
- See [Limits](/reference/limits/) for sizes and counts.

The folder may hold other files. The command sends only `manifest.json` and the files it names.

The project id comes from the product name: lower case, words joined by hyphens.
`Shop app` becomes `shop-app`. Choose another with `--project <id>`.
