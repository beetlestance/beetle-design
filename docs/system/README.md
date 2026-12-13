# System

What is built now: the D0 walking skeleton. Each page names the code it describes and
changes in the same commit as that code ([decision 009](../decisions/009-documentation-structure.md)).
Future work is in [plans](../plans/README.md).

## Installation

`docker-compose.yml` and `.env.example` at the root ([decision 013](../decisions/013-compose-installation.md)).

| Service | Image target | Does |
| --- | --- | --- |
| `setup` | `backend` | One-shot, no network: creates `data/backend/` and migrates `design.sqlite`, then exits |
| `backend` | `backend` | Fastify on 4571, internal network only; healthy when `/api/v1/health` answers |
| `web` | `web` | Nginx on 8080, published at `127.0.0.1:4570`: the built web app, `/api/` to the backend |

Every service is read-only, drops all capabilities, has no new privileges, a 16 MiB `/tmp`
and CPU, memory and process limits. Data lives in the named volume
`beetle-design-<instance>-data`, owned by the image's `node` user (1000).

## API

Operations are listed in `contracts/operations.json`; bodies follow `contracts/schemas/`.

| Operation | Answer |
| --- | --- |
| `GET /api/v1/health` | `{ status: "ok", version, schema }` |
| `GET /api/v1/projects` | `{ projects: [{ id, name, createdAt }] }`, newest first |
| Anything else | 404 `{ error: "not_found", message }` |

Every response is `no-store`. A request whose `Host` is not the configured origin's host
(`BEETLE_DESIGN_ORIGIN`, default `http://127.0.0.1:4570`) or the internal listen address
gets 403 `host_not_allowed`, which blocks DNS rebinding. Unexpected errors are logged and
answer 500 `internal_error`.

## Database

SQLite through `node:sqlite`, WAL, `synchronous = FULL`. The schema version is
`PRAGMA user_version` (now 1: `projects`). `setup` applies missing steps, each in one
transaction; the backend refuses to start on a database behind or ahead of its release.

Known gap: the database runs on the backend's main thread; the plan's single owner worker
thread comes with uploads.

## Web

Home only. It fetches the project list and checks it against the contract:

- no answer for 400 ms: the line "Opening projects";
- no projects: the first-run card, which says `push` and the sample arrive in later D0 tasks;
- projects: name and arrival time, newest first;
- no answer, or an answer that breaks the contract: the banner "Beetle Design is not
  answering" with **Retry**.

Nginx sends a strict CSP (`default-src 'self'`, no inline script, no eval), `nosniff`,
`frame-ancestors 'none'`; hashed assets are immutable and `index.html` is `no-cache`.
Schema checks are precompiled Ajv code, so neither the page nor the backend compiles code
at run time.
