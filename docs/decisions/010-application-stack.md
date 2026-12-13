# Decision 010: application stack

Status: accepted, 13 December 2026; updated the same day by
[decision 013](013-compose-installation.md). Routine library choices, following Beetle
Lab's decision 019 unless review says otherwise.

## Decision

- TypeScript with strict settings everywhere.
- Viewer: a static single-page application built with React 19 and Vite, React Router 7
  for links to every case and cell, TanStack Query 5 for server state, TanStack Virtual
  for the Matrix. Type is Geist, served locally, as in Beetle Lab.
- Backend: Node 24 and Fastify 5 with AJV, SQLite through `node:sqlite`, served behind
  Nginx in a Docker Compose installation ([decision 013](013-compose-installation.md)).
- A Node command-line client (`beetle-design`) runs adapters and pushes bundles and review
  files to an installation.
- Bundle manifest validated by JSON Schema 2020-12; generated TypeScript types; drift is a
  CI failure.
- Images checked and thumbnails generated once at upload with `sharp` (libvips), with a
  pixel limit.
- Container images for Linux on amd64 and arm64, on the GitHub container registry.
- Viewer tested with Vitest and Playwright, including an axe scan of its own screens.

## Why

The viewer needs links, a large virtualised grid, keyboard navigation and offline use. It
needs no server rendering or SEO, so a static application fits. Matching Beetle Lab's
stack lets the same people and agents work on both and reuse conventions, not code.

## Alternatives

| Option | Outcome |
| --- | --- |
| Vue or Svelte | Viable; no advantage, and different conventions from Beetle Lab |
| Desktop app (Electron, Tauri) | Deferred; a loopback server and browser already work offline |
| Server-rendered framework | Rejected; nothing needs server rendering |

## Review triggers

Revisit if D2's sandboxed rendering or D5's agent API needs a different server runtime.
