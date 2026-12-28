# System

What is built now. Each doc names the code it describes and changes in the same commit as
that code.

## Installation

`docker-compose.yml` and `.env.example` at the root (decision 013); releases pin images in
`beetle-design.env` ([release](release.md)).

| Service | Does |
| --- | --- |
| `backend` | Fastify on 4571, internal network only. Before listening it creates `data/{backend,blobs,staging}`, migrates the database and installs the sample and the sample design; healthy when `/api/v1/health` answers |
| `web` | Nginx on 8080, published at `127.0.0.1:4570`: the app, `/docs/`, and `/api/` to the backend |

Every service is read-only, drops all capabilities, has no new privileges, a 16 MiB `/tmp`
and CPU, memory and process limits. Data lives in the volume `beetle-design-<instance>-data`,
owned by `node` (1000).

## Areas

| Doc | Covers |
| --- | --- |
| [api.md](api.md) | Every route, its access and the rules for every request |
| [cli.md](cli.md) | The `beetle-design` command: its commands, sign-in and where the token is kept |
| [uploads.md](uploads.md) | Upload steps, image checks, publishing, the sample, removal |
| [imports.md](imports.md) | `.zip` imports, the bundle and Playwright adapters, staged imports |
| [review.md](review.md) | `review.json`, write rules, the Review screen's comments and decisions |
| [comparison.md](comparison.md) | Revision list, comparison index, changed regions, compare screens |
| [comment-export.md](comment-export.md) | The Markdown report and its dialog |
| [designs.md](designs.md) | Design projects: workspace files, checks, internal versions, the sample design |
| [design-structure.md](design-structure.md) | How a new design's folder is laid out, what the format needs, and suggestions |
| [web.md](web.md) | Home, Installation, Review, Matrix and Checks, Nginx, docs site |
| [security.md](security.md) | Sessions, OIDC, accounts, roles, audit, supply chain |
| [services.md](services.md) | SQLite or PostgreSQL, blobs on the volume or S3, Redis, backup and restore |
| [release.md](release.md) | The release workflow and what a release holds |

## Code map

| Path | Holds |
| --- | --- |
| `backend/` | Hexagonal API: `domain`, `application`, `ports`, `adapters`, `bootstrap` ([CONTEXT](../../backend/CONTEXT.md)) |
| `web/` | The React app and Nginx config ([CONTEXT](../../web/CONTEXT.md)) |
| `contracts/` | JSON Schemas, `operations.json`, generated types and validators ([CONTEXT](../../contracts/CONTEXT.md)) |
| `tools/` | Backend bundling, the sample generator, release scripts ([CONTEXT](../../tools/CONTEXT.md)) |
| `site/` | User documentation (Astro Starlight) |
