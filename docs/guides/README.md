# Guides

How to run and develop Beetle Design from source.

## Run the installation

Needs Docker with Compose v2.

```text
cp .env.example .env
docker compose up -d --build        → http://127.0.0.1:4570
docker compose down                 stops it; the data volume stays
```

Push a bundle (a folder with `manifest.json` and the files it names):

```text
docker compose run --rm setup token                 prints a push token once
npm ci && npm run build:cli
BEETLE_DESIGN_TOKEN=<token> node dist/cli/beetle-design.js push bundle <folder> --to http://127.0.0.1:4570
```

From Beetle Lab's screenshot suite, with optional board exports:

```text
node dist/cli/beetle-design.js push beetle-lab ../beetle-lab/web/visual --boards <exports> --to http://127.0.0.1:4570
```

Add `--dry-run` to see the counts without sending anything.

Change the port with `BEETLE_DESIGN_PORT`. If people open it under another address, set
`BEETLE_DESIGN_ORIGIN` to exactly that address, or the API answers 403.

To open it from other machines, put a TLS proxy in front and set
`BEETLE_DESIGN_ACCESS=network` with an `https://` `BEETLE_DESIGN_ORIGIN`. Each browser then
pairs once with a code that `docker compose run --rm setup pair` prints, valid 10 minutes.

## Develop

Needs Node 24.12 or later (`node:sqlite` and the toolchain need it).

```text
npm ci
npm run generate:contracts          after changing contracts/schemas/
BEETLE_DESIGN_DATA=.agent-work/data node --import tsx backend/src/bootstrap/setup.ts
BEETLE_DESIGN_DATA=.agent-work/data BEETLE_DESIGN_LISTEN_HOST=127.0.0.1 npm run dev:backend
npm run dev:web                     → http://127.0.0.1:4570, /api proxied to 4571
```

## Docs site

`site/` is a separate package (Astro Starlight), not an npm workspace:

```text
cd site && npm ci --ignore-scripts --include=optional
npm run dev                         → http://127.0.0.1:4321/docs/
npm run build                       site/dist and site/csp/docs-csp.conf; fails on a broken link
```

`npm run dev:web` does not serve `/docs/`; the `web` image does.

## Check

| Command | Checks |
| --- | --- |
| `npm run check` | Contract drift, types, format, lint, import boundaries and cycles, file and doc limits, doc links |
| `npm test` | Contracts, backend and web tests (Vitest) |
| `npm run build` | `dist/web` (Vite), `dist/backend` and `dist/cli/beetle-design.js` (tsup, one file per entry) |

CI runs the same commands, then builds both images and starts the installation
(`.github/workflows/ci.yml`).
