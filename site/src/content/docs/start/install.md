---
title: Install
description: Start Beetle Design with Docker Compose on your own machine and open Home.
sidebar:
  order: 1
---

Beetle Design runs as three Linux containers under Docker Compose. Install a release from
its published images, or build from a copy of the source.

## Requirements

- Docker with Compose v2, on amd64 or arm64.
- Git, only to build from source.

## Install a release

Each [release](https://github.com/beetlestance/beetle-design/releases) carries a
`docker-compose.yml`, `renderer-seccomp.json` and a `beetle-design.env` that names its images by digest. Save the
last as `.env`. The worker needs Linux user namespaces for the Chromium sandbox.

```sh
mkdir beetle-design && cd beetle-design
curl -fsSLO https://github.com/beetlestance/beetle-design/releases/latest/download/docker-compose.yml
curl -fsSLO https://github.com/beetlestance/beetle-design/releases/latest/download/renderer-seccomp.json
curl -fsSL -o .env https://github.com/beetlestance/beetle-design/releases/latest/download/beetle-design.env
docker compose pull
docker compose up -d --no-build
```

Settings such as `BEETLE_DESIGN_PORT` go on new lines in the same `.env`. To upgrade, first
back up:

```sh
docker compose stop web backend
docker compose run --rm --no-deps -T backend node /app/backup.js > design-before-upgrade.tar
```

then, if you run a release before 0.95.0, update to
[0.95.0](https://github.com/beetlestance/beetle-design/releases/tag/v0.95.0) and start it once. After
that, download all three files of the newer release and run the last two commands again. Going back
to the previous release means restoring that backup and its images: see
[Back up, restore and upgrade](/guides/backup-restore/). Releases up to 0.10.0 have no
`backup.js`; for those, back up the data volume with the backend stopped.
When upgrading from 0.2 or earlier, add `--remove-orphans` to `up` once: it removes the
old `setup` container, which later releases no longer have.

## Build from source

```sh
git clone https://github.com/beetlestance/beetle-design.git
cd beetle-design
cp .env.example .env
docker compose up -d --build
```

The first start builds all three images, so it takes a few minutes. Either way, open
[http://127.0.0.1:4570](http://127.0.0.1:4570). A new installation shows **Add project** and the
samples, marked **Example**: a small made-up app as screenshots and as a live design, to learn
on, installed when the backend first starts.

These docs are part of every installation, at `/docs/` on the same address.

## What runs

| Service   | Does                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------- |
| `backend` | The API. Before it answers, it creates the data folders, updates the database and installs the samples.         |
| `web`     | Nginx. Serves the app and these docs, and forwards `/api/` to the backend.                                      |

Every container is read-only, drops all Linux capabilities and has CPU, memory and
process limits.

## Your data

Data lives in a Docker volume named `beetle-design-main-data`. Stopping the installation
keeps it:

```sh
docker compose down
```

Do not add `-v` unless you want to delete every project. To keep a copy elsewhere, see
[Back up, restore and upgrade](/guides/backup-restore/).

## Settings

Docker Compose reads `.env`. Every value in `.env.example` is the default.

| Setting                             | Default                 | Does                                                                         |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `BEETLE_DESIGN_INSTANCE`            | `main`                  | Names the Compose project and the data volume.                               |
| `BEETLE_DESIGN_BIND`                | `127.0.0.1`             | The host address the web service listens on.                                 |
| `BEETLE_DESIGN_PORT`                | `4570`                  | The host port.                                                               |
| `BEETLE_DESIGN_ORIGIN`              | `http://127.0.0.1:4570` | The exact address people open. The API answers only to it.                   |
| `BEETLE_DESIGN_MCP_ORIGIN`          | the origin              | The address agents use, when it is another one.                              |
| `BEETLE_DESIGN_ACCESS`              | `local`                 | `network` lets other machines in, with sign-in.                              |
| `BEETLE_DESIGN_TRUSTED_PROXIES`     | none                    | Proxies whose [forwarded addresses](/guides/network-access/#behind-a-proxy-each-visitors-address) are believed. |
| `BEETLE_DESIGN_SAMPLE`              | `on`                    | `off` stops the backend from installing the samples.                         |
| `BEETLE_DESIGN_BLOB_RETENTION_DAYS` | `7`                     | Days a stored file nothing uses is kept before the daily cleanup deletes it. |
| `BEETLE_DESIGN_AUDIT_DAYS`          | `180`                   | Days the audit list of sign-ins and access changes is kept (30 to 730).      |

If you change the port, or open the installation under another name, set
`BEETLE_DESIGN_ORIGIN` to exactly that address. Otherwise every API call answers
403 `host_not_allowed`. This check blocks DNS rebinding attacks.

Settings for [PostgreSQL](/guides/postgresql/), [S3-compatible storage](/guides/s3-storage/),
[Redis](/guides/redis/) and [sign-in](/guides/network-access/) are in their guides.

## The samples

The image carries a small sample: six cases of a made-up task app on two skins and two
viewports, with boards, a contrast finding, a known issue, missing shots and shots that
were not scanned. The backend installs it as the project `_sample`, shown on Home
marked **Example**, with the same checks as a pushed bundle. No push can name it, so a project of your own may
be called `sample`. Starting again adds nothing. An installation from an earlier release, where
the sample was project `sample`, moves it to `_sample` at its first start, once; if you pushed to
`sample` too, that project stays yours with its history. A second sample, **Sample: Mossy design** (project `_design`), is the same app as a live design.

For a first walkthrough, open **Sample: Mossy design** and choose **Play**. Pick **Check notification settings**,
open **Settings**, then return to **Inbox**. The progress bar follows both presses. Try **Comment on a task**
to see how a prototype moves between states. To leave feedback for a teammate, switch to **Review** and
pin your comment there. Prototype comments stay inside the simulation.

Once installed, a sample is never put back if its
project is gone, for example after **Remove** on Home. If the sample fails a check, the backend
logs a warning with the reason, removes what it sent, and the installation starts without it. Set
`BEETLE_DESIGN_SAMPLE=off` in `.env` before the first start to skip it.

By default the installation listens on your own machine only. To use it from other machines,
see [Open from other machines](/guides/network-access/).
