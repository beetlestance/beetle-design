# HTTP API

Operations: `contracts/operations.json`; bodies: `contracts/schemas/`; routes:
`backend/src/adapters/http/`. Every route declares its permission and scope in
`route-access.ts` (an undeclared route fails at startup). A session whose role does not reach
answers 403 `forbidden_role`; a project the caller has no role on answers 404
`project_not_found`, and an organisation likewise 404 `organisation_not_found`. Below, "Admin" means the Owner or an Admin of the installation, "project
Admin" also an Admin of that project or its organisation, and "Reviewer" any role that may judge
([roles](security.md#roles-decision-022-stage-3)). Browser writes need CSRF and the exact
`Origin` ([security](security.md)). "Session" means a browser session only; a token is admitted
where "Token" is written and on every other read of a project, and on `GET /activity` with
**upload** ([permissions](security.md#personal-access-tokens)).

| Operation | Access | Answer |
| --- | --- | --- |
| `GET /api/v1/health` | Public | `{ status, version, schema }` |
| `POST`, `GET`, `DELETE /api/v1/session` | Exchange / session | `{ csrf, expiresAt, access, role, organisations, projects, account, mcpOrigin? }`: `role` `owner`, `admin`, `member` or `none` (`mcpOrigin` only when [set](security.md#two-addresses-decision-028)); `GET` repeats it, never mints; `DELETE` signs out this browser |
| `GET /api/v1/auth/oidc`, `/start`, `/callback`, `/sign-out` | Public | Network sign-in ([security](security.md)) |
| `GET /api/v1/installation` | Admin | Access, origin, provider, owner, which [screenshots are kept](services.md#old-screenshots) and their bytes |
| `GET`, `PUT /api/v1/installation/screenshots` | Admin | `{ versions, bytes }` that clearing would take now; `{ keep: "newest" \| "all" }`, 204 |
| `GET`, `DELETE /api/v1/sessions[/{id}]` | Session | This account's sessions (at most 200 with total); end one or all |
| `GET /api/v1/members`, `PATCH`, `DELETE /api/v1/members/{id}` | Admin | Everyone who has signed in and is not removed, those with no access first; `{ installation: "admin" \| null }` (Owner only) or `{ blocked }`. `DELETE` removes someone with no access (204): 409 `has_access` or `own_account`, 403 `owner_only`, 404 `member_not_found` |
| `GET /api/v1/organisations` | Token or session | The organisations the caller sees, with their role, project count and, for its Admin, people; `create` |
| `POST /api/v1/organisations`, `DELETE …/{o}` | Admin | Create; delete an empty one (409 `organisation_not_empty`, `last_organisation`) |
| `PATCH /api/v1/organisations/{o}` | Organisation Admin | Rename |
| `GET`, `POST /api/v1/organisations/{o}/members`, `PUT`, `DELETE …/{id}`, `POST …/members/lookup` | Organisation Admin | [Members](security.md#joining-and-members): `role` `admin`, `reviewer`, `viewer` or `chosen`, `projects` replacing single roles there; add by `email` (installation Admin also by `id`); lookup answers `{ addable }` (429 past 30 a minute). 409 `already_member`, `installation_admin`, `no_access_left`; 403 `owner_only` |
| `GET`, `POST /api/v1/projects/{p}/move` | Admin of both organisations | `?organisation=` previews `{ from, to, gain, change, lose, needsOwner }`; `POST { organisation }` moves (204), dropping roles on the project alone; 403 `owner_only` while `needsOwner` is not empty (another's Admin role on the project alone, and you are not the Owner); 409 `same_organisation` |
| `GET /api/v1/projects/{p}/settings` | Session | `{ name, organisation: { id, name }, largestText, design: { rtl } \| null }`; `largestText` is 100, 130, 150 or 200, `design` null without a design |
| `PATCH /api/v1/projects/{p}/settings` | Project Admin | `{ name?, largestText? }`, at least one; the name trimmed, 1 to 120 visible characters. Answers the settings; 409 `example_project` for an example. A push, import or edit never renames a project |
| `GET /api/v1/projects/{p}/members`, `PUT`, `DELETE /members/{id}` | Project Admin | Who has a role on the project, with `organisationRole` and `projectRole`; set or take a role on this project alone (204), for someone already in its organisation (else 404 `member_not_found`) |
| `GET /api/v1/audit` | Session | `?actor&kind&project&days&cursor` (`days` 1, 7, 180 or the retention): 100 rows a page; others than Admins get their own sign-ins and token rows |
| `GET`, `POST /api/v1/tokens`, `DELETE /api/v1/tokens/{id}` | Session | Own [tokens](#tokens); `?all=1` (Admin) everyone's; each lists `revocable`; the Owner's tokens are the Owner's to revoke (403 `owner_token`) |
| `GET`, `POST /api/v1/service-accounts`, `PATCH`, `DELETE …/{id}`, `GET …/seen` | Admin, session | [Service accounts](#service-accounts) |
| `GET /api/v1/projects` | Session | With `?summary=home`, also includes `head` (the id, label and creation date of the design version Home shows: the newest named, else the head; `design`'s statuses are counted there) or `thumbnail` (a relative image URL for screenshot projects with shots). Without it the response is unchanged. The projects the caller sees, most recent activity first, each with its `organisation`, `kind` (`screenshots` or `design`); `latest`, the newest revision with its `number`, counts and review progress by state (`null` without screenshots); and `design`, a design's screens by status with its open and fixed comments (`null` for screenshots) |
| `DELETE /api/v1/projects/{p}?createdAt=` | Project Admin | Removes the project ([uploads](uploads.md#removal)); with `createdAt`, only the one created then; 409 `project_busy` while an upload for it is open |
| `GET /api/v1/projects/{p}/revisions/{r}/thumbnail` | Session | Redirects to the first pictured case’s widest thumbnail for `?skin=light` or `dark`, falling back to the widest available. Returns 404 without a thumbnail. |
| `GET /api/v1/projects/{p}/revisions/{r}/preview` | Session | The first case with a thumbnail, its title and the widest thumbnail per skin in descending viewport width order. A revision without pictures has an empty list. |
| `GET /api/v1/projects/{p}/revisions/{r}` | Session | `r` an id or `latest`: manifest, path → SHA-256, image sizes and thumbnails. `private, no-cache` with an `ETag` of the answer; 304 to `If-None-Match` while it is unchanged |
| `GET /api/v1/projects/{p}/revisions`, `/compare`, `/compare/regions` | Session | [Comparison](comparison.md) |
| `GET`, `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Token or session (`PUT` Reviewer) | [Review](review.md) |
| `GET`, `POST /api/v1/projects/{p}/comment-export` | Session | [Comment export](comment-export.md) |
| `GET /api/v1/projects/{p}/design`, `/design/versions/{v}/files` | Session | A design's versions and who is editing; one version's files as text ([designs](designs.md)). |
| `GET /api/v1/projects/{p}/design/versions/{v}/preview` | Session | A picture, WebP up to 640 pixels wide and PNG beyond, kept by the browser for a week. Give `skin` and maximum pixel `width` for the first screen. Add `screen`, `state`, `profile` and `viewport` for a particular drawing. Supports `direction`. Add `file`, `element` and optionally zero-based `row` for `X-Preview-Marks` (`design-preview-marks`). |
| `POST /api/v1/projects/{p}/design` | Token or session + CSRF: Admin, the project's Admin for an existing project, or an organisation's Admin (`organisation` optional) | Creates a design from its files ([designs](designs.md#api)) |
| `GET /api/v1/projects/{p}/sides` | Token or session | Which sides a project has ([designs](designs.md#design-and-implementation)) |
| `GET /api/v1/projects/{p}/design/outline`, `/elements`, `/search`, `/versions/{v}/changes`, `/versions/{v}/ways` | Token or session | A design read small ([designs](designs.md#editing-api-agents)) |
| `GET /api/v1/projects/{p}/design/versions/{v}/checks` | Token (**read**) or session | What Checks lists for a version (`design-checks-response`), made of what is kept and drawing nothing; `?direction=` for a direction; 503 `checks_unavailable` where the renderer is not there, `renderer_busy` where it had no turn yet ([web](web.md#checks)) |
| `POST /api/v1/projects/{p}/design/operations`, `/versions`; `PUT`, `DELETE /design/locks/{screen}` | Token or project Admin session + CSRF | Edit by operations, name the head, screen locks |
| `GET /api/v1/projects/{p}/design/versions/{v}/handoff`, `/handoff/files`, `/handoff.zip` | Token or session | One named version for whoever builds it ([handoff](designs.md#handoff)) |
| `POST /api/v1/projects/{p}/design/app-files` | Token (**read**) or session + CSRF (Viewer) | The [files an app takes](designs.md#the-files-an-app-takes) from a named version, and which version each checksum sent is from; changes nothing |
| `GET /api/v1/projects/{p}/design/directions[/{d}]` | Token or session | A design's [directions](designs.md#directions) |
| `POST /api/v1/projects/{p}/design/directions`, `/{d}/close` | Token or project Admin session + CSRF | Start or close a direction |
| `POST /api/v1/projects/{p}/design/directions/{d}/use`, `DELETE …/{d}` | Project Admin session + CSRF, no token | Make it the design's next version; remove a used or closed one |
| `POST /api/v1/projects/{p}/design/directions/picks` | Project Admin session + CSRF, no token | The next version from a direction picked per screen; `dryRun` changes nothing ([designs](designs.md#directions)) |
| `GET /api/v1/projects/{p}/design/review` | Token or session | A design's comments, decisions, sorted content breaks and people. `?screen`, `?direction`; `?limit` (1 to 200, default 50) or `?cursor` answers one page ([designs](designs.md#pages-of-a-review)) |
| `POST /api/v1/projects/{p}/design/comments[/{id}/fix\|resolve\|reopen\|reply]`; `PATCH`, `DELETE /design/comments/{id}`; `PATCH /design/comments/{id}/reply`; `PUT`, `DELETE /design/decisions/{screen}` (`state` for one state) | Token or session + CSRF (`fix` project Admin, the rest Reviewer; `PATCH` and `DELETE` of a comment its author only) | [Comments and decisions](designs.md#comments-and-decisions); a new comment or reply may carry its `id`, to be [sent again safely](designs.md#sending-a-comment-again) |
| `PUT`, `DELETE /api/v1/projects/{p}/design/approvals` | Token or session + CSRF (Reviewer) | [Approving components and pages](designs.md#approving-components-and-pages) |
| `POST /api/v1/projects/{p}/design/sorted`, `DELETE /design/sorted/{id}` | Token or session + CSRF (Reviewer) | [Sorted breaks](designs.md#sorted-breaks) |
| `GET /api/v1/projects/{p}/events` | Session | Server-Sent Events: one word for each thing of the design that changed ([live updates](services.md#live-updates)); 404 `project_not_found`, 429 `too_many_streams` |
| `GET /api/v1/activity`, `DELETE /api/v1/activity/uploads/{id}` | Session | Of the newest 50 open, checking or refused uploads, those of projects the caller administers or organisations they are Admin of, each with its `organisation` (null when it is one you do not see); remove a refused one, or with `?cancel=true` an open one its sender gave up (409 `upload_open`, `upload_checking`, `upload_closed`) |
| `GET /api/v1/cli` | Public | The [`beetle-design` command](cli.md), one file for Node |
| `GET /api/v1/agent-skill` | Token (**read**) or session | A .zip with `beetle-design/SKILL.md` for [agents](designs.md#agents-mcp-and-the-skill) |
| `POST /mcp` | Token (not a session) | MCP, one JSON-RPC message ([MCP](#mcp)); `GET`, `DELETE` 405 |
| `GET /.well-known/oauth-protected-resource[/mcp]`, `/oauth-authorization-server` | Public | [MCP sign-in](#mcp-sign-in) discovery |
| `POST /oauth/register`, `GET /oauth/authorize`, `POST /oauth/token` | Public | [MCP sign-in](#mcp-sign-in) |
| `GET`, `POST /api/v1/oauth/requests/{id}` | Session | The consent screen's pending request, and its answer (`consent-request`) |
| `GET /api/v1/blobs/{sha256}` | Session | A shot, board or thumbnail a published revision names; `immutable`, `nosniff`, `sandbox` CSP; anything else 404 |
| `/api/v1/uploads…` | Token or project Admin session | [Uploads](uploads.md); a new project takes an optional `organisation`, else the oldest the caller may create in |
| `POST /api/v1/imports/{format}`, `/imports/staged/{id}` | Token or project Admin session | [Imports](imports.md); `?organisation=` for a new project |

A design's file reads and edits, its locks, review and comments also take `?direction=<id>`
([directions](designs.md#directions)).

## Tokens

`POST /api/v1/tokens` takes `{ name, permissions?, days? }` (`token-request`) and answers 201
with `secret`, shown only here, and the token (`token-created-response`). `GET` lists live
tokens, newest first, 100 a page (`?cursor` from `next`). `DELETE` revokes (204). 403
`forbidden_role` for a permission the role does not give, 404 `token_not_found`, 409
`token_limit`, 429 `too_many_attempts`.

Send a token as `Authorization: Bearer <token>`; cookies and CSRF then play no part:

```sh
export BEETLE_DESIGN_TOKEN=bd_...   # from Installation or Your tokens
auth="Authorization: Bearer $BEETLE_DESIGN_TOKEN"
base=http://127.0.0.1:4570/api/v1

curl -fsS -H "$auth" "$base/projects"                                   # read
curl -fsS -H "$auth" "$base/projects/_design/design/outline"            # read
curl --fail-with-body -H "$auth" -H 'Content-Type: application/zip' \
  --data-binary @bundle.zip "$base/imports/bundle?dryRun=true"          # upload
curl --fail-with-body -H "$auth" -H 'Content-Type: application/json' \
  -d @operations.json "$base/projects/{p}/design/operations"            # edit designs
curl --fail-with-body -X PUT -H "$auth" -H 'If-Match: "v3"' \
  -H 'Content-Type: application/json' -d @review.json \
  "$base/projects/{p}/revisions/latest/review.json"                     # comment and decide
```

## MCP

`/mcp`, outside `/api/v1`, is the Streamable HTTP transport of the
[Model Context Protocol](https://modelcontextprotocol.io), stateless. Send each message by
`POST` with `Authorization: Bearer`, `Content-Type: application/json` and
`Accept: application/json, text/event-stream`; the answer is JSON (202 for a notification).
It serves `initialize`, `ping`, `tools/list` and `tools/call`
([tools](designs.md#agents-mcp-and-the-skill)). A tool result is the API's response body, as
JSON text and `structuredContent`; a refusal is the same with `isError` and the API's
`{ error, message, problems? }`. 400 with a JSON-RPC error for a batch (-32600) or a body that
is not JSON (-32700).

## MCP sign-in

OAuth 2.1 for MCP clients, outside `/api/v1` ([rules](security.md#mcp-sign-in-oauth-21)).
Metadata, registration and token are on the MCP origin and authorize on the web origin
([two addresses](security.md#two-addresses-decision-028)).
Refusals are `{ error, error_description }` with the RFC 6749 and RFC 7591 codes; 429 and 503
answer `temporarily_unavailable`. Every response is `no-store`; no CORS headers.

- `POST /oauth/register`: JSON client metadata (`oauth-register-request`; unknown fields are
  ignored). 201 `{ client_id, client_id_issued_at, client_name, redirect_uris,
  token_endpoint_auth_method: "none", grant_types, response_types }`.
- `GET /oauth/authorize?response_type=code&client_id&redirect_uri&code_challenge&code_challenge_method=S256[&state][&resource]`:
  303 to `/consent?request=<id>`, or with `error` to a loopback redirect URI, else 400. A
  loopback `redirect_uri` may use any port; `state` is printable ASCII, at most 1,024.
- `POST /oauth/token`: form-encoded `grant_type=authorization_code`, `code`, `redirect_uri`,
  `client_id`, `code_verifier`, optionally `resource` (`oauth-token-request`). 200
  `{ access_token, token_type: "Bearer", expires_in }`.
- `GET /api/v1/oauth/requests/{id}` (`consent-response`) and `POST` with `{ decision:
  "approve" | "deny", permissions? }` answer the browser `{ redirect }`
  (`consent-redirect-response`); 404 `request_not_found` once answered or expired.

## Service accounts

`GET` answers `{ enabled, provider, accounts }` (`service-accounts-response`); `GET /seen` the
unregistered machines (`seen-machines-response`). `POST` takes `{ subject, name, permissions?,
clientId?, issuer? }` (`service-account-request`; `issuer`, when given, must be the configured
one) and answers 201; `PATCH` changes `name`, `permissions`, `clientId` (null stops requiring
one) or `disabled` (`service-account-patch-request`); `DELETE` 204. 400 for a subject that is a
person's, 404 `service_account_not_found`, 409 `service_accounts_off`,
`service_account_exists` or `service_account_limit`.

A registered machine sends its provider access token where a `bd_` token goes, with the same
routes and no `comment and decide` ([security](security.md#service-accounts)):

```sh
jwt=$(curl -fsS "$TOKEN_ENDPOINT" -u "$CLIENT_ID:$CLIENT_SECRET" \
  -d grant_type=client_credentials -d audience=beetle-design-api | jq -r .access_token)
base=https://design.example.com/api/v1

curl -fsS -H "Authorization: Bearer $jwt" "$base/projects"
curl --fail-with-body -H "Authorization: Bearer $jwt" -H 'Content-Type: application/zip' \
  --data-binary @bundle.zip "$base/imports/bundle?project=shop-app"
```

How the audience is requested (`audience`, `resource`, a scope or a client setting) is the
provider's choice; `TOKEN_ENDPOINT` is its discovery document's `token_endpoint`.

## Rules for every request

- Every response is `no-store`, but a picture by its hash (kept for good), a design's preview (a week), and a design's review
  ([asked again](designs.md#asking-again)), a version's files and a revision, which are `private, no-cache` and answer
  304 to `If-None-Match`. The GET of `review.json` answers 304 too but stays `no-store`.
- `GET …/events` alone stays open; its request limits are in [live updates](services.md#live-updates). Unknown routes answer 404 `{ error: "not_found", message }`.
- `Host` must be the configured origin's host (`BEETLE_DESIGN_ORIGIN`, default
  `http://127.0.0.1:4570`), the host of `BEETLE_DESIGN_MCP_ORIGIN` when set, or the internal listen
  address, else 403 `host_not_allowed`. A
  repeated `Host` or `Origin` answers 400 `duplicate_header`; headers over 16 KiB 431.
- Errors carry fixed codes and sentences only (`http-errors.ts`), never exception text or
  paths: `invalid_request` 400, `body_too_large` 413, `unsupported_media_type` 415,
  `request_timeout` 408, `internal_error` 500 (logged).
- Limits (`serverLimits` in `server.ts`, `body-deadline.ts`): JSON bodies 1 MiB (9 MiB to start
  an upload, 24 MiB to create a design), a request within 5 min (imports 30 min), headers 10 s, idle 30 s
  (5 min to finish an upload), keep-alive 5 s, 64 connections.
- Project ids: read, review, compare, export and removal take
  `^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$` (`http/params.ts`); pushes and imports the same
  without `_`, which is reserved for the installation's own projects.

## Design analysis

A signed-in project reader can send a `design-analysis-request` to
`POST /projects/{project}/design/versions/{version}/analysis` with an optional
`direction` query. Coverage selects a screen and profile. Check selects a state,
profile, skin and viewport. Board selects a state, skin, profile, dimensions and
optional fixture and conditions for temporary marks. These return `design-results`.
Break selects one screen, with `largestText` when the project's is not 200, and streams one `design-results` per line as
`application/x-ndjson`. A completed run ends with state `done`. An interrupted
stream leaves only local progress; empty lines only keep the connection. The public results upload route is removed.

Eight of these and of the list of Checks are asked of the renderer at once; the next wait their turn. One that has
none after 45 seconds is answered 503 `renderer_busy` with `Retry-After`, and is to be asked again; a Break UI run
waits in its stream instead. `analysis_unavailable` says the renderer cannot be reached, refused the work or stopped
answering ([busy and unavailable](services.md#busy-and-unavailable)).
