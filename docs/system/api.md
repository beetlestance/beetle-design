# HTTP API

Operations: `contracts/operations.json`; bodies: `contracts/schemas/`; routes:
`backend/src/adapters/http/`. Every route declares its permission and scope in
`route-access.ts` (an undeclared route fails at startup). A session whose role does not reach
answers 403 `forbidden_role`; a project the caller has no role on answers 404
`project_not_found`. Below, "Admin" means the Owner or an Admin of the installation, "project
Admin" also the Admin of that project, and "Reviewer" any role that may judge
([roles](security.md#roles-decision-022-stage-3)). Browser writes need CSRF and the exact
`Origin` ([security](security.md)).

| Operation | Access | Answer |
| --- | --- | --- |
| `GET /api/v1/health` | Public | `{ status, version, schema }` |
| `POST`, `GET`, `DELETE /api/v1/session` | Exchange / session | `{ csrf, expiresAt, access, role, every, projects, account }`; `GET` repeats it, never mints; `DELETE` signs out this browser |
| `GET /api/v1/auth/oidc`, `/start`, `/callback` | Public | Network sign-in ([security](security.md)) |
| `GET /api/v1/installation` | Admin | Access, origin, provider, owner, push token status |
| `GET`, `DELETE /api/v1/sessions[/{id}]` | Session | This account's sessions (at most 200 with total); end one or all |
| `GET /api/v1/members`, `PATCH`, `DELETE /api/v1/members/{id}` | Admin | People and invited emails; change a role or chosen projects, or allow a blocked person again (`blocked` alone, else 400); remove. 400 for a project named twice; 409 `installation_admin` (projects for an installation Admin), `no_access_left` (remove instead) |
| `GET`, `POST /api/v1/access-rules`, `DELETE /api/v1/access-rules/{id}` | Admin | [Access rules](security.md#members-and-access-rules-decision-024); `DELETE` answers `{ sessionsEnded }` |
| `GET /api/v1/projects/{p}/members`, `PUT`, `DELETE /members/{id}` | Project Admin | Who has a role on the project; set or take it (204). A project Admin's changes apply to that project only: taking a role writes `none` (listed as such), and never withdraws an invite, blocks or removes anyone, which the installation's Admins do through `/members` and `/access-rules` |
| `GET /api/v1/audit` | Session | `?actor&kind&project&days&cursor` (`days` 1, 7, 180 or the retention): 100 rows a page; others than Admins get their own sign-ins |
| `GET`, `PUT /api/v1/push-token` | Admin | Status and `ETag`; `PUT` needs `If-Match` and reveals the new token once |
| `GET /api/v1/projects` | Session | The projects the caller sees, most recent activity first, each with its `kind` (`screenshots` or `design`) and `latest` revision counts and review progress (`null` for a design) |
| `DELETE /api/v1/projects/{p}` | Project Admin | Removes the project ([uploads](uploads.md#removal)); 409 `project_busy` while an upload for it is open |
| `GET /api/v1/projects/{p}/revisions/{r}` | Session | `r` an id or `latest`: manifest, path → SHA-256, image sizes and thumbnails |
| `GET /api/v1/projects/{p}/revisions`, `/compare`, `/compare/regions` | Session | [Comparison](comparison.md) |
| `GET`, `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Token or session (`PUT` Reviewer) | [Review](review.md) |
| `GET`, `POST /api/v1/projects/{p}/comment-export` | Session | [Comment export](comment-export.md) |
| `GET /api/v1/projects/{p}/design`, `/design/versions/{v}/files` | Session | A design's versions and who is editing; one version's files as text ([designs](designs.md)) |
| `GET /api/v1/projects/{p}/design/outline`, `/elements`, `/search`, `/versions/{v}/changes` | Push token or session | A design read small ([designs](designs.md#editing-api-agents)) |
| `POST /api/v1/projects/{p}/design/operations`, `/versions`; `PUT`, `DELETE /design/locks/{screen}` | Push token or project Admin session + CSRF | Edit by operations, name the head, screen locks |
| `GET /api/v1/projects/{p}/design/review` | Push token or session | A design's comments, decisions and people ([designs](designs.md#comments-and-decisions)) |
| `POST /api/v1/projects/{p}/design/comments[/{id}/fix\|resolve\|reopen]`; `PUT`, `DELETE /design/decisions/{screen}` | Push token or session + CSRF (`fix` project Admin, the rest Reviewer) | [Comments and decisions](designs.md#comments-and-decisions) |
| `GET /api/v1/activity`, `DELETE /api/v1/activity/uploads/{id}` | Session | Of the newest 50 open, checking or refused uploads, those of projects the caller administers; remove a refused one (409 `upload_open`, `upload_checking`, `upload_closed`) |
| `GET /api/v1/blobs/{sha256}` | Session | A shot, board or thumbnail a published revision names; `immutable`, `nosniff`, `sandbox` CSP; anything else 404 |
| `/api/v1/uploads…` | Token or project Admin session | [Uploads](uploads.md) |
| `POST /api/v1/imports/{format}`, `/imports/staged/{id}` | Token or project Admin session | [Imports](imports.md) |

## Rules for every request

- Every response is `no-store`. Unknown routes answer 404 `{ error: "not_found", message }`.
- `Host` must be the configured origin's host (`BEETLE_DESIGN_ORIGIN`, default
  `http://127.0.0.1:4570`) or the internal listen address, else 403 `host_not_allowed`. A
  repeated `Host` or `Origin` answers 400 `duplicate_header`; headers over 16 KiB 431.
- Errors carry fixed codes and sentences only (`http-errors.ts`), never exception text or
  paths: `invalid_request` 400, `body_too_large` 413, `unsupported_media_type` 415,
  `request_timeout` 408, `internal_error` 500 (logged).
- Limits (`serverLimits` in `server.ts`, `body-deadline.ts`): JSON bodies 1 MiB (9 MiB to start
  an upload), a request within 5 min (imports 30 min), headers 10 s, idle 30 s, keep-alive
  5 s, 64 connections.
- Project ids: read, review, compare, export and removal take
  `^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$` (`http/params.ts`); pushes and imports the same
  without `_`, which is reserved for the installation's own projects.
