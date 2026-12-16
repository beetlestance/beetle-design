# Decision 013: a Docker Compose installation that runs anywhere

Status: accepted, 13 December 2026. Details in the
[foundations plan](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/foundations.md).

## Decision

Beetle Design is installed like Beetle Lab: one `docker-compose.yml` and `.env.example` at
the repository root, run with `docker compose up -d` on a laptop, a home server or a VPS.

- Services (amended by [decision 020](020-http-only-operation.md): no `setup`; the backend
  migrates and installs the sample at start): `web` (Nginx: viewer, `/api`, screenshots), `backend` (Fastify), `setup`
  (migrations, upgrades, push token, and the sample project, shipped in the image and
  installed by default); later `render` (D2) and `checks` (D3), with no
  network. Only `web` publishes a port: `127.0.0.1:4570` by default.
- Every service read-only, no capabilities, no new privileges, with resource limits. No
  service mounts the Docker socket.
- All data in one named volume: SQLite through `node:sqlite` for state, and screenshots
  stored once each by SHA-256. Both sit behind ports, so Postgres and S3-compatible
  storage can be added later; neither is required.
- Bundles arrive through one upload protocol for the command line, CI and the browser:
  declare files and hashes, send only the missing ones in chunks, validate everything on
  seal, publish whole or refuse whole.
- One administrator until accounts exist: Beetle Lab's local session model, a hashed push
  token for the command line and CI, network access opt-in behind HTTPS. Every decision
  and comment records its actor now, so accounts need no migration.
- Upgrades follow Beetle Lab: an upgrade floor, backup, forward migrations, health
  check, activation and rollback.

## Why

The product is reviewed by people on other machines and pushed to by CI, which a command
on one laptop cannot serve. Beetle Lab's installation model is proven, documented and
familiar to the same people and agents. Storing each screenshot once keeps repeated
revisions cheap (Beetle Lab's baselines are 72 MB per revision).

## Alternatives

- A command that serves a folder on loopback (the earlier decision 010): rejected; no CI
  push, no second reviewer, no home of projects.
- Postgres and object storage from the start: rejected; two more services to run for a
  single administrator. Kept possible behind ports.
- A hosted service: out of scope ([roadmap](../plans/roadmap.md)).

## Consequences

D0 includes a backend, a database and an upload protocol. The viewer is served by Nginx,
not by the command. Every installation, including the maintainers' own, uses this same
file ([decision 003](003-standalone-product.md)).

## Review triggers

Revisit when accounts arrive, or if one SQLite owner thread limits several reviewers.
