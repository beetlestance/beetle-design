# Guides

How to run and develop Beetle Design from source.

## Run the installation

Needs Docker with Compose v2.

```text
cp .env.example .env
docker compose up -d --build        → http://127.0.0.1:4570
docker compose down                 stops it; the data volume stays
```

To import a bundle (a folder with `manifest.json` and the files it names), open **Manage push token** on Home, then:

```text
cd <folder> && zip -qr ../bundle.zip . && cd ..
curl -fsS -H "Authorization: Bearer <token>" -H 'Content-Type: application/zip' \
  --data-binary @bundle.zip http://127.0.0.1:4570/api/v1/imports/bundle
```

A Playwright run goes to `/api/v1/imports/playwright?revision=<label>`. Add `dryRun=true` to see the
counts without publishing anything.

Change the port with `BEETLE_DESIGN_PORT`. If people open it under another address, set
`BEETLE_DESIGN_ORIGIN` to exactly that address, or the API answers 403.

To open it from other machines, put a TLS proxy in front and set
`BEETLE_DESIGN_ACCESS=network` with an HTTPS origin and an OIDC provider. See
[network access settings](../../site/src/content/docs/guides/network-access.md).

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
| `npm run build` | `dist/web` (Vite) and `dist/backend` (tsup) |

CI runs the same commands, then builds both images and starts the installation
(`.github/workflows/ci.yml`).

The S3 suite (`backend/test/s3-integration.test.ts`) is skipped unless
`BEETLE_DESIGN_TEST_S3_ENDPOINT` names an S3-compatible endpoint, such as a disposable local
MinIO started with path-style access, with its keys in `AWS_ACCESS_KEY_ID` and
`AWS_SECRET_ACCESS_KEY`. Each run makes and deletes its own bucket. CI runs it in `ci/s3`.

The Redis suite (`backend/test/redis-integration.test.ts`) is skipped unless
`BEETLE_DESIGN_TEST_REDIS_URL` names a disposable Redis or Valkey, such as
`redis://:password@127.0.0.1:6379/0`. Each run uses its own key prefix and deletes its keys.
CI runs it in `ci/redis`.

The PostgreSQL suite (`backend/test/postgres-integration.test.ts`) is skipped unless
`BEETLE_DESIGN_TEST_POSTGRES_URL` names a disposable PostgreSQL, such as
`postgres://beetle:password@127.0.0.1:5432/beetle_design`. Each test makes its own schema and
drops it. CI runs it in `ci/postgres`.
