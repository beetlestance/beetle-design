# backend

The HTTP API and the installation's state. Hexagonal: `domain` and `application` import no
Node, Fastify or database code; `ports` name what the core needs (asynchronous);
`adapters` implement them; `bootstrap` reads settings and wires everything.

- Inputs: HTTP under `/api/v1`, and MCP at `/mcp` (`adapters/http/agents/`, each tool one
  API request in process; [api](../docs/system/api.md)), its sign-in under `/oauth/` and
  `/.well-known/` (`adapters/http/oauth/`); environment
  (`BEETLE_DESIGN_DATA`, `_ORIGIN`, `_MCP_ORIGIN`, `_ACCESS`, `_TRUSTED_PROXIES`, `_LISTEN_HOST`, `_LISTEN_PORT`, `_SAMPLE`,
  `_SAMPLE_DIR`, `_SAMPLE_DESIGN_DIR`, `_PREVIEW_FILE`, `_CLI_FILE`, `_BLOB_RETENTION_DAYS`, `_AUDIT_DAYS`, `_OIDC_*`, `_POSTGRES_*`, `_S3_*`, `_REDIS_*`); the sample bundle in `sample/`
  (written by `tools/sample/build.ts`) and the sample design in `sample-design/` (stored as written).
- Outputs: JSON shaped by `@beetle-design/contracts`; every response `no-store`.
- Effects: `bootstrap/prepare.ts` creates `data/{backend,blobs,staging}`, creates or migrates the SQLite
  or PostgreSQL schema in one transaction and installs the sample as `_sample`
  ([uploads](../docs/system/uploads.md#sample)) and the sample design as `_design`
  ([designs](../docs/system/designs.md)). Uploads stage in `staging/` and publish to
  `blobs/` or the bucket; the seal decodes images with `sharp` in the background. Offline
  tools: `import-sqlite.ts`, `copy-blobs.ts`, `backup.ts`, `restore.ts`
  ([services](../docs/system/services.md)).
- Access (decision 022): `domain/access.ts` says which role applies; `ports/access.ts` changes
  people, rules, grants, sessions and audit rows in one transaction;
  `adapters/http/route-access.ts` declares every route's permission.
- Tokens: `domain/tokens.ts`, `application/token-auth.ts` (who a request's token acts as, its
  use rows) and `application/tokens.ts`; `adapters/http/session/bearer.ts` is the token path of
  the guard. A token is checked against its person's role on every request and its secret is
  stored only as a hash ([security](../docs/system/security.md#personal-access-tokens)).
- Service accounts: `domain/machines.ts`, `application/machine-auth.ts` (which account a
  verified token is) and `application/service-accounts.ts`; `session/machine-keys.ts`
  verifies the provider's JWT (only the configured issuer is asked for keys) and
  `session/machine-bearer.ts` is its path of the guard
  ([security](../docs/system/security.md#service-accounts)).
- MCP sign-in: `domain/oauth.ts`, `application/oauth-clients.ts`, `oauth-consent.ts` and
  `oauth-exchange.ts`; `ports/oauth.ts`, and `AccessStore.authorization` for the steps that write
  a token or audit row ([security](../docs/system/security.md#mcp-sign-in-oauth-21)).
- Old screenshots: `domain/screenshots.ts` (what a review holds on to) and
  `application/clear-screenshots.ts`, run after a publish, with the sweep and on a change of the
  setting ([services](../docs/system/services.md#old-screenshots)).
- Rules: a check that guards a write runs inside the store method's transaction. Removal
  deletes only blobs nothing else names (`sqlite/orphans.ts`, under the blob lock); the daily
  unused-files sweep uses the same rule after the retention ([services](../docs/system/services.md#blob-storage)). Every
  route declares its roles in `route-access.ts`. `review.json` lifecycle rules live in
  `domain/review-merge.ts` ([review](../docs/system/review.md)). Design edits splice source
  text by element id (`domain/design-html.ts`, parse5), apply all or none
  (`domain/design-edit.ts`) and pass `designProblems` before one checkpoint is stored; screen
  locks are in memory (`application/design-locks.ts`). Which sides a project has is
  `application/sides.ts`; pairing them, by id, is the viewer's. A handoff is made from one named version when asked
  for (`domain/handoff.ts`, `application/handoff.ts`), never stored, as are the files an app takes
  (`domain/app-files.ts`, `application/app-files.ts`; the components' in `app-component-files.ts` of both). Which screens a direction changed is `domain/screen-differs.ts`
  (with `css-rules.ts`), and which new states may be ones that moved `domain/moved-states.ts`. A design's comments, decisions and sorted breaks are per-item
  operations with a row each (`domain/design-review.ts`), not a `review.json`; what the version a page shows says
  of them is `application/review-standing.ts`.
- Limits: `domain/limits.ts`, `serverLimits` in `server.ts`, `body-deadline.ts`; one import at
  a time; 8 MiB chunks and batches.
- Failure: startup refuses a database ahead of this release and invalid settings; errors
  answer `{ error, message, problems? }` with fixed sentences (`http-errors.ts`) and are logged.
