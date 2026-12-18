---
title: Import your first bundle
description: Create a push token, zip a bundle folder and import it with one HTTP request.
sidebar:
  order: 2
---

A bundle is a folder of screenshots with a `manifest.json` that lists every case, skin
and viewport. Each bundle you import becomes a revision of a project, and Home lists it.
Everything goes through the HTTP API, so any CI system can import with `curl`.

Before importing your own, you can open the sample from Home: under **Examples**, below your
projects, **Sample: Mossy** is a small made-up app with each state the viewer has. It is not one
of your projects: pushes never land in it.

Have a bundle or a Playwright output folder as a .zip and a browser at hand? Skip the token:
on Home, use **Upload screenshots** (below).

## 1. Create a push token

On Home, open **Add project** or find **Push from a project** on the first-run card.
Choose **Manage push token**, then **Create push token**. Copy the token before
closing the panel. See [the push token](/guides/push-token/) for replacing it.

## 2. Zip the bundle

```sh
cd my-bundle && zip -qr ../my-bundle.zip . && cd ..
```

`manifest.json` may be at the top of the archive or inside one folder.

## 3. Import it

```sh
export BEETLE_DESIGN_TOKEN=<token>
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @my-bundle.zip http://127.0.0.1:4570/api/v1/imports/bundle
```

The answer, `202`, names the upload and what the archive held:

```json
{
  "dryRun": false,
  "upload": { "id": "5f0c…", "state": "checking" },
  "bundle": { "product": { "name": "Shop app", "revision": "1f2e3d4" }, "cases": 12, "shots": 30, "boards": 0, "files": 31, "bytes": 4100000 },
  "notes": []
}
```

The installation then decodes every image. Ask how far it has got with the upload id:

```sh
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" http://127.0.0.1:4570/api/v1/uploads/<id>
```

`state` is `sealed` once the revision is published, with the revision and its counts, or
`refused` with the reason. To import a Playwright run instead, see
[Import a Playwright run](/guides/import-playwright/).

## 4. See it on Home

Open [http://127.0.0.1:4570](http://127.0.0.1:4570). The project is listed with three
thumbnails, its revision, when it was imported, and the review so far: cases approved,
changes requested, open comments, a bar, and how many cases are not reviewed. Click the row
to review it case by case: see [Review cases](/guides/review-cases/). The bundle's own counts
(shots, missing, scanned, findings) are in Review's **All cases**. While an import is under way,
Home shows it under **Uploads** with the images checked so far.

To delete a project, use **Remove** on its row. A dialog names the project and what goes:
its revisions, its review and its uploads, and the stored files no other project uses.
Removing the sample (under **Examples**) is final too: the backend does not add it back.

If the installation refuses the bundle, the import answers `422` with the reason, or the
upload ends `refused`. Home keeps a refused upload under **Uploads**, marked **Refused.**: **Details** opens
a page with the project, when the upload started and the reason, and **Remove** deletes it. See [Troubleshooting](/reference/troubleshooting/).

## Or upload a .zip in the browser

On Home, **Upload screenshots** takes one .zip of a bundle folder or of a Playwright output
folder: drop it on the card, or choose it with **Drop a .zip here, or choose a file**. It needs no push token. For a bundle the page reads and checks
the archive, then sends it through the same steps and checks, and shows how far it has
got. When the revision is published it links to it. See
[Bundles](/concepts/bundles/#upload-a-zip) for what the page refuses. Playwright output opens a
dialog that checks it first ([Import a Playwright run](/guides/import-playwright/#from-home)).
