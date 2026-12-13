# backend

The HTTP API and the installation's state. Hexagonal: `domain` and `application` import
no Node, Fastify or SQLite; `ports` name what the core needs; `adapters` implement them.

- Inputs: HTTP under `/api/v1`; environment (`BEETLE_DESIGN_DATA`, `_ORIGIN`, `_LISTEN_HOST`,
  `_LISTEN_PORT`).
- Outputs: JSON shaped by `@beetle-design/contracts`; every response `no-store`.
- Effects: `setup` creates `data/backend/` and migrates `design.sqlite`; the server reads it.
- Limits: 1 MiB request bodies; exact `Host` check (origin host, internal listen address).
- Failure: start refuses a database behind or ahead of this release; errors answer
  `{ error, message }` and are logged, never hidden.
- Test: `npx vitest run backend`.
