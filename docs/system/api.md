# HTTP API

Operations: `contracts/operations.json`; bodies: `contracts/schemas/`; routes:
`backend/src/adapters/http/`. Every route declares the roles it admits in `route-access.ts`
(an undeclared route fails at startup). "Owner" routes answer a Viewer 403 `forbidden_role`.
Browser writes need CSRF and the exact `Origin` ([security](security.md)).

| Operation | Access | Answer |
| --- | --- | --- |
| `GET /api/v1/health` | Public | `{ status, version, schema }` |
| `POST`, `GET`, `DELETE /api/v1/session` | Exchange / session | `{ csrf, expiresAt, access, role, account }`; `GET` repeats it, never mints; `DELETE` signs out this browser |
| `GET /api/v1/auth/oidc`, `/start`, `/callback` | Public | Network sign-in ([security](security.md)) |
| `GET /api/v1/installation` | Owner | Access, origin, provider, owner, push token status |
| `GET`, `DELETE /api/v1/sessions[/{id}]` | Owner | This account's sessions (at most 200 with total); end one or all |
| `GET`, `POST /api/v1/viewers`, `DELETE /api/v1/viewers/{id}` | Owner | Allow-list ([Viewers](security.md#viewers)); `DELETE` answers `{ sessionsEnded }` |
| `GET`, `PUT /api/v1/push-token` | Owner | Status and `ETag`; `PUT` needs `If-Match` and reveals the new token once |
| `GET /api/v1/projects` | Session | Projects, most recent activity first, each with its `kind` (`screenshots` or `design`) and `latest` revision counts and review progress (`null` for a design) |
| `DELETE /api/v1/projects/{p}` | Owner | Removes the project ([uploads](uploads.md#removal)); 409 `project_busy` while an upload for it is open |
| `GET /api/v1/projects/{p}/revisions/{r}` | Session | `r` an id or `latest`: manifest, path → SHA-256, image sizes and thumbnails |
| `GET /api/v1/projects/{p}/revisions`, `/compare`, `/compare/regions` | Session | [Comparison](comparison.md) |
| `GET`, `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Token or session (`PUT` owner) | [Review](review.md) |
| `GET`, `POST /api/v1/projects/{p}/comment-export` | Session | [Comment export](comment-export.md) |
| `GET /api/v1/projects/{p}/design`, `/design/versions/{v}/files` | Session | A design's versions and who is editing; one version's files as text ([designs](designs.md)) |
| `GET /api/v1/projects/{p}/design/outline`, `/elements`, `/search`, `/versions/{v}/changes` | Push token or session | A design read small ([designs](designs.md#editing-api-agents)) |
| `POST /api/v1/projects/{p}/design/operations`, `/versions`; `PUT`, `DELETE /design/locks/{screen}` | Push token or owner session + CSRF | Edit by operations, name the head, screen locks |
| `GET /api/v1/projects/{p}/design/review` | Push token or session | A design's comments, decisions and people ([designs](designs.md#comments-and-decisions)) |
| `POST /api/v1/projects/{p}/design/comments[/{id}/fix\|resolve\|reopen]`; `PUT`, `DELETE /design/decisions/{screen}` | Push token (`fix`) or owner session + CSRF (the rest) | [Comments and decisions](designs.md#comments-and-decisions) |
| `GET /api/v1/activity`, `DELETE /api/v1/activity/uploads/{id}` | Owner | Newest 50 open, checking or refused uploads; remove a refused one (409 `upload_open`, `upload_checking`, `upload_closed`) |
| `GET /api/v1/blobs/{sha256}` | Session | A shot, board or thumbnail a published revision names; `immutable`, `nosniff`, `sandbox` CSP; anything else 404 |
| `/api/v1/uploads…` | Token or owner session | [Uploads](uploads.md) |
| `POST /api/v1/imports/{format}`, `/imports/staged/{id}` | Token or owner session | [Imports](imports.md) |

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
