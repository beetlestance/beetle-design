# Decisions

The choices that still constrain the code, one entry each. Code comments cite them by number
("decision 012"). Change an entry when the decision changes; do not add a file per decision.
Numbers missing from the list were retired.

| No. | Decision |
| --- | --- |
| 001 | The interface is reviewed and approved before its API or backend is built. Design output is a specification to judge, never production code; generating application code is out of scope. |
| 002 | MIT license with the Beetlestance notice. Third-party fonts, icons and brand assets keep their own terms and notices. |
| 003 | Standalone public product: no private CI, registry or service; CI is GitHub Actions here. |
| 004 | Review before editing: the viewer came first, then live rendering, checks and the agent API; direct editing on a canvas comes last and only if reviewers still need it. Every phase still produces or consumes the bundle manifest the viewer reads. |
| 005 | A design (from D2) is a folder of plain HTML and CSS inside Beetle Design: token-only styles, layout primitives as classes, components as `<template>` files, a content schema and fixtures; never a framework or binary format. |
| 006 | From D2, agents edit designs through the HTTP API with small targeted operations, also offered through an MCP server that is a client of the same API, never by resending whole files. An agent holds a lock on the screen it changes (heartbeat, expires in 30–60 s) so two agents never edit it at once. People do not edit until D7, so there is no take-over before then; reviewers see agent activity read only. |
| 007 | From D3, checks run against rendered pages, through the DOM and computed styles, never against source: in the reader's own browser (results stay in the page and say so), and later, optionally, in a pinned one for agents, so the same checks run on a design package and on any implementation. |
| 008 | Design versions are internal: file contents in the blob store by SHA-256, a version is the list of path → hash in the database. The history is never exposed or exported as a repository; a handoff is one named version's files. Every edit is a checkpoint; a named version (with its intent as the message) is what people comment on, approve and compare. |
| 010 | Strict TypeScript. Web: React 19, Vite, React Router 7, TanStack Query and Virtual, Geist served locally. Backend: Node 24, Fastify 5, AJV, `node:sqlite`, `sharp`. Contracts are JSON Schema 2020-12. Checks are formatting and linting only. |
| 012 | The viewer's chrome is neutral grey with zero chroma (dark `#1c1c1c`–`#2f2f2f`, text `#e3e3e3`; light is grey, not white). Hue only on small status marks, comment pins and what is selected (the outlined comment card and element, and the pin being placed, in the blue of `--info`); Approve is emphasised by lightness. The reviewer picks the surround (dark, mid, light). Controls float over a full-screen surface and never resize the screenshot; Matrix has no gaps between columns. |
| 013 | Installed with one `docker-compose.yml`: `web` (Nginx, the only published port, `127.0.0.1:4570`) and `backend` (Fastify). Every service read-only, no capabilities, no Docker socket. One data volume; each blob stored once by SHA-256. |
| 014 | Review state lives in the installation's database. For screenshot projects `review.json` is the exchange format agents read and write over HTTP with `ETag`/`If-Match`; a design's comments and decisions are small per-item operations (in the spirit of 006). |
| 015 | One browser session per client: 256-bit random, only hashes stored, 8 hours, never renewed silently. Local access mints it by a same-origin exchange on loopback only; a `GET` never mints a credential. No CORS. |
| 016 | One review per project across revisions. Comments and decisions record the revision id and shot hashes they were made on; the server stamps actors and times. One URL takes a personal access token or a session. |
| 017 | The browser unpacks an upload .zip itself and sends files through the same upload routes as any client, with strict archive limits. |
| 018 | Small files go several to a request (`/uploads/{id}/batch`, at most 8 MiB and 1,000 files), four requests in flight; each file takes the chunk write path. |
| 019 | Network access needs HTTPS and an OpenID Connect provider. The first verified login with the configured owner email claims the installation; after that issuer and subject identify the owner. |
| 020 | HTTP is the only interface: no command line or operator command. The backend migrates and installs the sample before listening. `POST /api/v1/imports/{format}` is the one route where the server unpacks an archive. |
| 021 | Comment export produces one Markdown report the reviewer copies or downloads; the installation writes to no outside service. Direct publishing comes later. |
| 022 | Identity now, teams in stages: actors are stored as identities and access checks name roles, never "the owner". Stage 2 was read-only Viewers; stage 3 (the Access phase) is team review with roles, personal tokens and service accounts. Delivered in part: Owner, Admin, Reviewer and Viewer per installation and project, and the audit of sign-ins and access changes; tokens and service accounts follow. |
| 023 | The approved prototype ([design/](design/README.md)) is the interface reference. A difference is approved in the interface pull request or it is a defect. New prototypes start from the reference; approved screenshots replace the old ones. |
| 024 | The owner-kept Viewers allow-list became access rules: exact emails or `@domain` (at most 1,000) as Reviewer or Viewer, on every project or chosen ones. Every route declares its permission and scope; roles are read on each request, and removing access ends the affected sessions at once. |
| 025 | Imports read what standard tools generate (Playwright JSON report, axe-core); no hand-kept case lists. Boxes only when measured. |
| 026 | PostgreSQL, S3-compatible storage and Redis are each optional and chosen by environment. Durable state stays in the database; Redis holds only transient state. No silent fallback. One backend instance per installation. |
| 027 | The tool backs up only what it owns (SQLite and volume blobs); external stores are the operator's. Restore writes only to an empty volume. Upgrades apply every missing migration step in one transaction; going back is restore plus the previous release's images. |
| 028 | Two addresses. Everything a program calls is on `BEETLE_DESIGN_MCP_ORIGIN` (metadata, issuer, registration, token, `/mcp`, the resource); sign-in, authorize and consent are on `BEETLE_DESIGN_ORIGIN`. Both come from configuration, never from the request's `Host`. Unset, the first is the second. |
