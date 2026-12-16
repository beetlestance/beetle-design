# HTTP-only operation

Status: proposed, 16 December 2026. Maintainer direction: drop the command line and
every operator command; keep the Compose file. Decision draft:
[020](../../decisions/020-http-only-operation.md).

## Outcome

Everything an operator, CI job or agent does goes through the HTTP API or the web app.
Installing is `docker compose up -d`; there is no `docker compose run`, no `setup`
service and no `beetle-design` command. A CI job needs only `curl`.

## What changes

| Today | After |
| --- | --- |
| `setup` service migrates, installs the sample, exits | The backend migrates and installs the sample when it starts, before it listens |
| `docker compose run --rm setup token` | **Manage push token** on Home, or `PUT /api/v1/push-token` with a session |
| `beetle-design push bundle / beetle-lab / playwright` | `POST /api/v1/imports/{format}` with a .zip body |
| `--dry-run` | `POST /api/v1/imports/{format}?dryRun=true`: the same checks and counts, nothing published |
| `beetle-design review pull / push` | `GET` and `PUT .../review.json` with `ETag` / `If-Match` (already the API) |
| `cli/` workspace, `build:cli`, CLI docs | Removed; the docs show `curl` |

The browser's **Upload a bundle** keeps unpacking in the page (decision 017). Accepting
Beetle Lab and Playwright archives there too is a later step.

## Startup

1. Create the data folders, open SQLite, check the upgrade floor, migrate forward.
2. Install the sample once unless `BEETLE_DESIGN_SAMPLE=off`; a refused sample is a
   warning in the log, as today.
3. Listen. Health answers only after 1 and 2, so `web` still waits for a healthy backend.

A failed migration stops the backend with the same sentence `setup` prints today.
`docker compose up -d --remove-orphans` removes the old `setup` container on upgrade.

## Imports

`POST /api/v1/imports/{format}`, `format` one of `bundle`, `beetle-lab`, `playwright`.

- **Credentials:** the push token, or a session with CSRF (the upload routes' rule).
- **Query:** `project` (optional, as `--project`), `revision` (the label; default
  `import-<UTC time>` since the server has no Git), `boards` (Beetle Lab: a folder inside
  the archive), `dryRun`.
- **Body:** `application/zip`, streamed to `staging/`; at most 4 GiB, hashed as it
  arrives. Nginx gets a separate location with that limit, request buffering off and a
  30-minute timeout; other routes keep 9 MiB.
- **Unpacking:** the browser reader's rules, ported to the backend: no encryption,
  stored and deflate only, no ZIP64, no links, safe relative names only, no duplicates
  in any case, no overlaps, at most 40,000 files, 40 MiB a file, 4 GiB in all, a ratio
  over 200:1 above 1 MiB refused. Inflation stops at the declared size. Files land in a
  task-owned staging folder that is removed afterwards.
- **Converting:** the Beetle Lab and Playwright adapters move from `cli/` into the
  backend and read the unpacked folder as they read a local folder today.
- **Publishing:** the result goes through the existing seal checks and appears under
  Uploads on Home. The response is `202` with the upload id;
  `GET /api/v1/uploads/{id}` reports progress and the published revision or refusal.
- **Limits:** one import unpacking at a time; a second waits or is refused with `busy`.

## Removing the command line

- Delete `cli/`, `build:cli`, `dist/cli` and the CLI reference and guides.
- `tools/release/smoke.sh` and `tools/acceptance/measure-matrix.sh` use `curl` and the
  import route; CI and the release workflow stop building the CLI.
- The site's push guides become one **Import** guide with `curl` for each format, and the
  agent guide shows `review.json` with `curl` and `If-Match`.

## Delivery

| Step | Done when |
| --- | --- |
| 1. Startup migrates | No `setup` service; a fresh and an upgraded volume start healthy; `setup token` gone |
| 2. Import route | All three formats import from a .zip with `curl`; hostile archives refused with a sentence; dry run |
| 3. Remove the CLI | No `cli/`; smoke, measurement, CI and release use HTTP; docs rewritten |
| 4. Release 0.3.0 | Breaking: CHANGELOG names the removed commands and the upgrade step |

## Risks

| Risk | Mitigation |
| --- | --- |
| A hostile archive now reaches the backend | Same refusals as the page, streamed to disk, bounded output, one unpack at a time, fuzz tests |
| Large bodies through nginx | Dedicated location, no buffering, staging on the data volume |
| No pre-send dedup: every import sends the whole archive | Acceptable for CI; the batch upload protocol stays for clients that want it |
| Headless first token | On the host, the loopback session exchange works with `curl`; network installs use the owner's sign-in |
