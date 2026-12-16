---
title: Push your first bundle
description: Create a push token, build the beetle-design command and send a bundle to Home.
sidebar:
  order: 2
---

A bundle is a folder of screenshots with a `manifest.json` that lists every case, skin
and viewport. Each bundle you push becomes a revision of a project, and Home lists it.

Before pushing your own, you can open the sample project from Home: **Open the sample**
shows a small made-up app in Review, with each state the viewer has.

Have a bundle as a .zip already? Skip the token and the command: on Home, use
**Upload a bundle** (below).

## 1. Create a push token

On Home, open **Add project** or find **Push from a project** on the first-run card.
Choose **Manage push token**, then **Create push token**. Copy the token before
closing the panel. See [push token management](/guides/push-token/) for replacement.

## 2. Build the command

The `beetle-design` command is built from the same source:

```sh
npm ci
npm run build:cli
```

This writes one file, `dist/cli/beetle-design.js`.

## 3. Push

Give the token in `BEETLE_DESIGN_TOKEN`, and the folder to push:

```sh
export BEETLE_DESIGN_TOKEN=<token>
node dist/cli/beetle-design.js push bundle ./my-bundle --to http://127.0.0.1:4570
```

To push a Beetle Lab screenshot suite instead, see [Push a Beetle Lab suite](/guides/push-beetle-lab/).

The command prints what it does as it goes:

```text
Bundle Shop app 1f2e3d4: 12 cases, 30 shots, 0 boards; 31 files, 4.1 MB.
The installation needs 31 of 31 files (4.1 MB).
Sent 31 of 31 files, 4.1 MB of 4.1 MB.
Checking the bundle on the installation.
Decoded 0 of 30 images and made thumbnails.
Published Shop app 1f2e3d4 as revision … of project shop-app.
12 cases, 30 shots (6 expected shots missing), 0 boards,
30 shots scanned and 0 not scanned, 4 findings.
```

Push the same bundle again and the installation needs 0 files. It adds no revision and prints the latest one again.

## 4. See it on Home

Open [http://127.0.0.1:4570](http://127.0.0.1:4570). The project is listed with its
revision, when it arrived, its counts and three thumbnails. Click its name to review it
case by case: see [Review cases](/guides/review-cases/). While a push is under way, Home
shows it under **Uploads** with the files and bytes that have arrived, then the images
checked. **Add project** shows these push commands again, **Upload a bundle** and **Open the sample**.

To delete a project, use **Remove** on its row. A dialog names the project and what goes:
its revisions, its review and its uploads, and the stored files no other project uses.
Removing the sample is final too: the backend does not add it back.

If the installation refuses the bundle, the command prints the reason and exits with
code 1. Home keeps the refused upload under **Uploads**: **Details** shows the reason and
**Remove** deletes it. See [Troubleshooting](/reference/troubleshooting/).

## Or upload a .zip

On Home, **Upload a bundle** takes one .zip of a bundle folder: choose it with
**Choose a .zip** or drop it on the card. It needs no push token. `manifest.json` may be at
the top of the archive or inside one folder. The page reads and checks the archive, then
sends it through the same steps and checks as a push, and shows how far it has got. When
the revision is published it links to it. See [Bundles](/concepts/bundles/#upload-a-zip)
for what the page refuses. A refused upload stays under **Uploads** with its reason, as a refused push does.
