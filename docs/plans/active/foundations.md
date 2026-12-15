# Foundations

Status: active, approved 13 December 2026. How Beetle Design is installed, stores data
and grows, for D0 and the phases after it. Recorded in decisions
[013](../../decisions/013-compose-installation.md) and
[014](../../decisions/014-review-state-in-the-installation.md).
Follows Beetle Lab's conventions (checked 13 December 2026) and says where it departs.

## Shape of the product

Like Beetle Lab, Beetle Design is **a Docker Compose installation that runs anywhere**: a
laptop, a home server or a VPS. It listens on loopback by default; reaching it from other
machines is an opt-in setting behind HTTPS. One administrator, no accounts yet; accounts
come later without a data migration (see Access). The `beetle-design` command is a client:
it builds bundles from screenshot runs and pushes them to an installation.

This replaced [decision 010](../../decisions/010-application-stack.md)'s "a command serves
the bundle on loopback, no database in D0", the viewer plan's
[Delivery](viewer.md#delivery) section, and where the [review file](review-file.md)
lives (see Review file).

## Services

```text
web        Nginx: the built viewer, /api → backend, /blobs from the volume (read-only).
           The only service with a published port: 127.0.0.1:4570 by default.
backend    Node 24, Fastify 5: API, uploads, validation, thumbnails, review state.
setup      One-shot: prepares the volume, runs migrations, installs the sample project
           (shipped in the image, installed by default), creates the push token. Also runs
           upgrades.
render     D2: design packages on a second origin, sandboxed (see Isolation).
checks     D3: headless Chromium for checks; no network.
```

Every service uses Beetle Lab's runtime block: read-only root, `cap_drop: [ALL]`,
`no-new-privileges`, a small `tmpfs` for `/tmp`, CPU, memory and process limits, local
logs capped. Networks: `control` is internal (web, backend); `render` and `checks` have
no route out. No service mounts the Docker socket: nothing here starts containers.

## Repository layout

```text
contracts/   JSON Schema 2020-12: bundle manifest, review file, HTTP operations list;
             generated types and reference, --check drift gate
backend/     hexagonal like beetle-lab app/: domain, application (one use case per
             module), ports, adapters (http, sqlite, blobs, images), bootstrap
web/         React viewer: features/<name>/ with an index and CONTEXT.md; Nginx config
cli/         the client: import adapters (beetle-lab, playwright), push, review pull/push
install/     setup: volume preparation, migrations, upgrade, push token
tools/       check-architecture, check-docs, check-status-colours, ported from Beetle Lab
docker-compose.yml   at the root, like Beetle Lab's
.env.example         every setting with its default; copied to .env, which Compose reads
```

Installing is `cp .env.example .env`, then `docker compose up -d` from the repository or a
release folder. `.env` is ignored by Git; it holds settings, and the push token stays in
the volume, never in `.env`.

Beetle Lab's architecture rules apply as written. No package is shared with Beetle Lab
([decision 003](../../decisions/003-standalone-product.md)).

## Stack

Node 24, ESM, strict TypeScript; Fastify 5 with AJV from the contracts; React 19, React
Router 7, TanStack Query 5, TanStack Virtual for the Matrix; Vite, tsup, Vitest, Testing
Library, Playwright, axe; **Geist**, served locally as Beetle Lab does. New against Beetle
Lab: `sharp` (libvips) for image checks and thumbnails. Images for amd64 and arm64,
published to the GitHub container registry.

## Data

All data lives in one named volume, `beetle-design-<instance>-data`, for Beetle Lab's
reason (its decision 037: bind mounts stall SQLite on Docker Desktop).

```text
data/backend/design.sqlite       projects, revisions, uploads, decisions, comments, settings
data/blobs/sha256/ab/cd/<hash>   screenshots, boards, thumbnails, manifests
data/staging/<upload>/           uploads in progress
data/config/                     installation settings, push token (hashed)
```

- **SQLite** through `node:sqlite`, one owner thread, write-ahead log, numbered forward
  migrations, a newer schema refused: Beetle Lab's storage contract, unchanged.
- **Blobs are content-addressed.** A screenshot unchanged between two revisions is stored
  once, so a second push of Beetle Lab's 72 MB of baselines costs only what changed.
  Blobs are written once and never edited; removal is by reference counting.
- **Ports keep both swappable.** The blob store is local by default; an S3-compatible
  adapter (MinIO, R2, S3) is a later option. The database stays SQLite until accounts and
  several writers need Postgres. Neither is required to install.

## Getting a bundle in

One protocol for the command line, CI and the browser, extended from Beetle Lab's staged
inputs:

1. `POST /api/uploads` with the manifest: every file's path, size and SHA-256.
2. The answer lists the blobs the installation does not have yet.
3. The client sends only those, in chunks of at most 8 MiB, at the committed offset;
   identical retries are accepted.
4. `POST /seal`: the backend checks the manifest against the schema and the
   [viewer limits](viewer.md#limits), every hash, and every image with `sharp`
   (format, dimensions, pixel limit); then makes thumbnails and publishes the revision
   in one transaction. Anything over a limit refuses the whole upload with the reason.

`beetle-design push <adapter> <folder> --to <url>` does all of this. The browser's
**Upload a bundle** reads the .zip in the page and sends files through the same steps,
so the server never unpacks an archive. Nginx accepts request bodies up to 9 MiB.

## Review file

Review state lives in the database, so several reviewers and a later account system
work. `review.json` stays the exchange format agents read and write
([decision 011](../../decisions/011-review-comments-as-agent-tasks.md)):
`GET` and `PUT /api/projects/{p}/revisions/{r}/review.json`, with `ETag` and `If-Match`,
so an agent's write is refused if the review changed since it read it. `beetle-design
review pull` writes the file next to the bundle in a repository; `review push` sends
an agent's changes back. Every decision and comment records its actor from day one
(`admin`, `token:ci`), so accounts later need no migration.

## Isolation

| Phase | What runs | Containment |
| --- | --- | --- |
| D0 | PNGs decoded in the browser | Validated at upload; SVG boards converted to PNG, never served; CSP `default-src 'self'`, `frame-ancestors 'none'`, `nosniff` |
| D2 | Design package HTML and CSS | The `render` service on its own port, so another origin; shown in `<iframe sandbox>`; CSP allows only the viewer's runtime, `connect-src 'none'` |
| D3 | Headless Chromium | The `checks` service: no network, read-only design input, time and memory limits |

## Caching

Blobs are served by hash with `Cache-Control: public, max-age=31536000, immutable`, so the
browser cache does the work. Built viewer assets are hashed and immutable; `index.html`
is `no-cache`. The manifest of a published revision never changes. Review state and
every API write are `no-store`. Thumbnails load first; the full image replaces them at
the size the manifest gives, so nothing moves.

## Access

Beetle Lab's model until accounts exist, with one session per browser
([decision 015](../../decisions/015-browser-sessions.md)): loopback by default; a
custom-header exchange, strict cookie, exact `Host` and `Origin`, CSRF token, no CORS. The command line and CI use a **push
token** that `setup token` creates and the installation stores hashed. Network access is
opt-in (`BEETLE_DESIGN_ACCESS=network`) and requires an HTTPS origin and an OIDC provider
([decision 019](../../decisions/019-oidc-owner.md)).

## Upgrades and backup

Beetle Lab's upgrade model: each release names the oldest release it upgrades from;
`setup upgrade` backs up, migrates forward, health-checks and activates, and rolls back
on failure. A backup is an online SQLite copy plus the blob folder, which only ever grows
by new files.

## Version control

Real Git from D5 ([decision 008](../../decisions/008-git-backed-workspace.md)),
with the system `git` in the backend image. Workspaces are repositories in the volume
that push to and pull from the user's Git host. Screenshots stay in the blob store, out
of Git history; Git keeps the manifests that name them. Quiet checkpoints go to
`refs/beetle-design/checkpoints/*`; only named versions are commits.
