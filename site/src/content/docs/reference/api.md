---
title: HTTP API
description: The operations under /api/v1, the design routes, the import route that takes a .zip, and the upload protocol.
sidebar:
  order: 2
---

The API is under `/api/v1` on the installation's address. Bodies are JSON. The schemas
are in [`contracts/schemas/`](https://github.com/beetlestance/beetle-design/tree/main/contracts/schemas)
and the operations in
[`contracts/operations.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/operations.json).

## Operations

| Operation                                          | Needs            | Answer                                                |
| -------------------------------------------------- | ---------------- | ----------------------------------------------------- |
| `GET /api/v1/health`                               | Nothing          | 200 `{ status: "ok", version, schema }`               |
| `POST /api/v1/session`                             | Same-origin page | 201 `{ csrf, expiresAt, access, account }` and the session cookie |
| `GET /api/v1/session`                              | Session          | 200 `{ csrf, expiresAt, access, account }`             |
| `DELETE /api/v1/session`                           | Session and CSRF | 204; signs out this browser only                      |
| `GET /api/v1/installation`                         | Session (Admins) | 200 access, origin, provider, owner and screenshot storage |
| `GET`, `PUT /api/v1/installation/screenshots`      | Session (Admins); CSRF to write | 200 `{ versions, bytes }` that clearing would take; 204 |
| `GET /api/v1/sessions`                             | Session          | 200 `{ sessionHours, total, sessions }`: this account's browsers |
| `DELETE /api/v1/sessions/{id}`                     | Session and CSRF | 204; signs out that browser                   |
| `DELETE /api/v1/sessions`                          | Session and CSRF | 204; signs out every browser, this one too   |
| `GET /api/v1/tokens`                               | Session          | 200 `{ tokens, next }`: your own, or everyone's with `all=1` (Admins) |
| `POST /api/v1/tokens`                              | Session and CSRF | 201 `{ secret, token }`                              |
| `DELETE /api/v1/tokens/{id}`                       | Session and CSRF | 204; revokes it; 403 `owner_token` for an Admin on the Owner's token |
| `GET /api/v1/service-accounts`, `…/seen`           | Session (Admins) | 200 `{ enabled, provider, accounts }`; `{ machines }` |
| `POST /api/v1/service-accounts`                    | Session and CSRF (Admins) | 201 the account                              |
| `PATCH`, `DELETE /api/v1/service-accounts/{id}`    | Session and CSRF (Admins) | 200 the account; 204                         |
| `GET /api/v1/projects`                             | Session          | 200 `{ projects }`: each with its organisation, kind, `latest` revision and design counts |
| `DELETE /api/v1/projects/{p}`                     | Session and CSRF | 204; removes the project and everything stored for it |
| `GET /api/v1/activity`                             | Session          | 200 `{ uploads, total }`: uploads not published yet   |
| `DELETE /api/v1/activity/uploads/{id}`             | Session and CSRF | 204; removes a refused upload                         |
| `GET /api/v1/projects/{p}/revisions/{r}/review.json` | Token or session | 200 the project's `review.json`, with `ETag` |
| `PUT /api/v1/projects/{p}/revisions/{r}/review.json` | Token, or session and CSRF; `If-Match` | 200 the stored `review.json`, with its new `ETag` |
| `GET /api/v1/projects/{p}/comment-export?revision=r` | Token or session | 200 `{ project, revision, current, earlier, excluded, people }`: the comments that may be exported |
| `POST /api/v1/projects/{p}/comment-export`         | Token, or session and CSRF | 200 `{ markdown, comments, cases, warnings }`: the report of the chosen comments |
| `GET /api/v1/projects/{p}/design/directions`, `…/{d}` | Token or session | 200 the design's directions, named alternatives to it; one of them |
| `POST /api/v1/projects/{p}/design/directions`, `…/{d}/close` | Token, or session and CSRF (project Admins) | 201 a new direction from the design; 200 closed. At most 4 open |
| `POST …/directions/{d}/use`, `DELETE …/directions/{d}` | Session and CSRF (project Admins) | 201 it is the design's next version; 204 removed. No token |
| `POST …/directions/picks` | Session and CSRF (project Admins) | `{ base, picks: { screen: direction }, heads?, dryRun? }`: 201 the next version from those picks; 200 for a dry run. No token |
| `GET /api/v1/projects/{p}/design/versions/{v}/handoff` | Token or session | 200 a named version for whoever builds it, as data; `?screens=all` includes screens not approved |
| `GET …/handoff/files?path=`, `GET …/handoff.zip`   | Token or session | 200 one of its files; all of them; 409 `nothing_approved` |
| `POST /api/v1/projects/{p}/design/app-files` | Token or session and CSRF | 200 the files an app takes from a named version, and which version each checksum sent is from |
| `POST /api/v1/uploads`                             | Token, or session and CSRF | 201 `{ id, missing, chunkSize, batch }`               |
| `PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` | Token, or session and CSRF | 200 `{ sha256, offset, size, complete }`              |
| `POST /api/v1/uploads/{id}/batch`                  | Token, or session and CSRF | 200 `{ files, bytes }`                                |
| `POST /api/v1/uploads/{id}/seal`                   | Token, or session and CSRF | 202 upload status                                     |
| `GET /api/v1/uploads/{id}`                         | Token or session | 200 upload status                                     |
| `POST /api/v1/imports/{format}`                    | Token, or session and CSRF | 202 `{ upload, archive, bundle, notes }`; 200 on a dry run, with `staged` when kept |
| `POST /api/v1/imports/staged/{id}`                 | Token, or session and CSRF | 202 `{ upload, archive, bundle, notes }`; 404, 410, 409 |

A design's file reads and edits, locks and comments also take `?direction=<id>`, and then work on
that direction without changing the design.

Other routes: [organisations](#organisations), [installation and sessions](#installation-and-sessions),
[designs](#designs), and `GET /api/v1/cli` (the [command](/guides/command-line/), public),
`GET /api/v1/agent-skill` (the [agent skill](/guides/connect-agent/#without-mcp)) and
`POST /mcp` ([MCP](/guides/connect-agent/), a token).

In the project list, `latest` is the newest revision with its counts, or `null` without
screenshots; `design` is `null` without a design.
Projects with the most recent activity come first.

The activity lists the newest 50 uploads that are `open`, `checking` or `refused`, with
`files` and `bytes` as `{ received, total }`, the manifest's `product` name and revision
once the seal read it (else `null`), `images` while checking and the `reason` of a refusal.
`total` counts them all. Only a refused upload can be removed: that deletes its partly sent
files and every stored file that no revision or other upload uses. An open upload answers
409 `upload_open` (one nobody finishes expires after 24 hours); one being checked 409
`upload_checking`; a sealed one 409 `upload_closed`; an unknown one 404 `upload_not_found`.

Removing a project deletes its revisions, its review, the uploads that published them and
its refused uploads, then every stored file and thumbnail that no other project or upload
uses. While an upload for the project is open or being checked the answer is
409 `project_busy`; an unknown project answers 404 `project_not_found`. Removing the sample
keeps the record that it was installed, so startup never adds it back.

Project ids that start with `_` belong to the installation: the shipped sample is `_sample`
(it was `sample` before). The project routes above, `review.json`, comparison and comment
export accept them; a push's `project` and an import's `project` option take only ids that
start with a letter or digit, so a push or import to `_sample` answers 400 `invalid_request`,
and `sample` is an ordinary project id. The project list includes `_sample` like any project.

## Rules for every request

- A script or agent sends an [access token](/guides/push-token/), `Authorization: Bearer <token>`,
  which is checked as a token only: cookies are ignored. Another
  `Authorization` scheme, such as a proxy's Basic, is left alone and the session decides. It is admitted on reads of projects and
  on the upload, import, review, comment and design editing routes, as its permissions and its
  person's role allow. Everything else needs a browser session.
- An MCP client can get a token by itself, with OAuth 2.1 after a person approves it in the
  browser: see [Connect an agent](/guides/connect-agent/).
- Browser routes need a session (below). Browser writes also need `X-CSRF-Token` and the
  exact `Origin`; a request whose `Sec-Fetch-Site` is not `same-origin` is refused.
- The `Host` header must be the host of `BEETLE_DESIGN_ORIGIN`, or of
  `BEETLE_DESIGN_MCP_ORIGIN` when [set](/guides/connect-agent/#when-the-proxy-cannot-let-agents-through).
  Any other host gets 403 `host_not_allowed`.
- Answers have `Cache-Control: no-store`. A design's review instead has an `ETag` and `private, no-cache`: send it
  back as `If-None-Match` and the answer is 304, with no body, while nothing changed.
- An error answers `{ error, message }`. `error` is a stable code; `message` is a sentence.
  The codes are listed in [Troubleshooting](/reference/troubleshooting/).

A registered [service account](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts)
sends its provider access token in the same header, and is admitted where a token with **read**,
**upload** or **edit designs** would be, on projects that exist. It never comments or decides.

## Browser sessions

On a loopback installation, the page starts a session itself: `POST /api/v1/session` with the header
`X-Beetle-Design: session`, the installation's exact address as `Origin`, and
`Sec-Fetch-Site: same-origin`. Each browser gets its own session in the `bd_session`
cookie (`HttpOnly`, `SameSite=Strict`, 8 hours). The installation stores only a hash of it.
`GET /api/v1/session` gives a reloaded page its CSRF token again; it never starts a session.
Both answers carry `role` (`owner` or `admin` of the installation, `member` for someone with a
role somewhere, `none` for someone with no access yet), `organisations` (`{ id, name, role }`,
`role` `null` for chosen projects only), `projects` (`{ id, organisation, role }`, empty for the
installation's Owner and Admins) and `account`: `{ kind, name, email, provider }`, `kind` being
`local` (named `Owner`, no email), `owner` or `member` (the name and email from that person's own
sign-in). Roles are read on every request.

| Role     | A session may                                                           |
| -------- | ----------------------------------------------------------------------- |
| Viewer   | Read projects, revisions, review files, comment exports and images      |
| Reviewer | Also comment, resolve, reopen and decide                                |
| Admin    | Also upload, import, edit designs, remove the project; move it (Admin of both organisations) |

A session whose role does not reach answers 403 `forbidden_role`; a project it has no role on
answers 404 `project_not_found`. On a network installation, a request whose session has ended
(signed out, expired, or its account blocked) answers 401 `session_ended`. A token is held to its
person's role in the same way.

## Organisations

Every project belongs to one organisation; `GET /api/v1/projects` names each project's. An upload
(`organisation` in the body) or an import (`?organisation=`) may say where a new project goes;
left out, it is the oldest organisation the caller may create in.

- `GET /api/v1/organisations`: those the caller sees, oldest first
  ([`organisations-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/organisations-response.schema.json)).
- `POST /api/v1/organisations` (`{ "name": "Field Studio" }`) and `DELETE …/{organisation}`, for
  the installation's Owner and Admins; `PATCH` renames, for its Admin. 409
  `organisation_not_empty` or `last_organisation`.
- `GET …/{organisation}/members`, for its Admin, and `POST` to add one: `role` (`admin`,
  `reviewer`, `viewer` or `chosen`), `projects`, and exactly one of `email` or `id` (the
  installation only). `POST …/members/lookup` (`{ "email": … }`) answers only `addable`; lookups
  and adds by email share a limit of 30 a minute.
- `PUT …/{organisation}/members/{id}` changes a role; `DELETE` takes the person out of that
  organisation.
- `GET /api/v1/projects/{project}/move?organisation={id}` says who would `gain`, `change` and
  `lose` access; `POST …/move` (`{ "organisation": … }`) moves it, dropping roles given on the
  project alone. An Admin of both organisations; 409 `same_organisation`. `needsOwner` lists those
  who are Admin of the project alone when the caller is not the Owner: the move then answers 403
  `owner_only`.

Changes to members and moves need a browser session; no token makes them.

## Installation and sessions

The installation and its members need the Owner's or an installation Admin's browser session;
sessions are anyone's own. Writes need the CSRF header and the exact `Origin`.

- `GET /api/v1/installation`
  ([`installation-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/installation-response.schema.json)):
  `access` and `origin`; `provider` (`host`, `issuer`, `clientId`, never the secret) or
  `null` on a loopback installation; `owner` (`name`, `email`) or `null`; `sessionHours`.
- `GET /api/v1/sessions`
  ([`sessions-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/sessions-response.schema.json)):
  this account's live sessions, newest first, at most 200, and their `total`. Each has an
  opaque `id`, `current` (this browser), `browser` ("Firefox on macOS"), `address`,
  `createdAt` and `expiresAt`. No token or hash is ever shown.
- `DELETE /api/v1/sessions/{id}` signs out one browser (404 `session_not_found` for an
  ended one or another account's); `DELETE /api/v1/sessions` signs out all of them. Both need
  the CSRF header and the exact `Origin`; signing out this browser clears its cookie.
- `GET /api/v1/members`
  ([`members-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/members-response.schema.json)): everyone who has signed
  in, those with no access yet first, with `status` (`active`, `blocked`), `installation`,
  `organisations`, `firstSeenAt`, `lastSeenAt` and live `sessions`.
- `PATCH /api/v1/members/{id}`
  ([`member-request.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/member-request.schema.json)): one field,
  `{ "installation": "admin" }` or `null` (the Owner only), or `{ "blocked": true }` or `false`.
- `GET /api/v1/projects/{project}/members`, `PUT …/members/{id}` (`{ "role": "viewer" }`) and
  `DELETE`: the roles on one project, for its Admin. A person is given one only when they already
  have a role in the project's organisation or on one of its projects.
- `GET /api/v1/audit?actor=&kind=&project=&days=&cursor=`
  ([`audit-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/audit-response.schema.json)): `days` is 1, 7 (default),
  180 or the retention set; `next` is the cursor of the next page. Others than the Owner and Admins see their own
  sign-ins.

On a network installation, sign in through `GET /api/v1/auth/oidc/start`. Before that,
`GET /api/v1/auth/oidc` answers anyone with the provider's name (`BEETLE_DESIGN_OIDC_NAME`, else its host), how long a session lasts and
whether the owner has signed in yet,
`{ "provider": "identity.example.com", "sessionHours": 8, "owned": true }`
([`sign-in-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/sign-in-response.schema.json)),
for the sign-in page; a loopback installation answers 404. Design creates its
browser session after the provider returns to `/api/v1/auth/oidc/callback`. A sign-in that
does not finish goes back to the sign-in page as `/?sign_in=<reason>`, where the reason is
`expired`, `failed`, `email_unverified`, `not_allowed`, `unavailable` or `busy`;
If the installation's transient state (Redis) does not answer, `start` and `callback` answer 503
`state_unavailable` with `Retry-After: 30`; a browser asking for HTML is sent with 303 to the page
`/sign-in/unavailable` instead.
`/api/v1/auth/oidc/sign-out` sends the browser on to the provider's own sign-out page, when it has
one, and back to the sign-in page. See
[Open from other machines](/guides/network-access/). At most 10 starts a minute are accepted
from one address.

## Designs

All under `/api/v1/projects/{p}/design`. Reads need any role on the project, or a token.
Comments and decisions need the Reviewer role. Creating and editing need an Admin, or a token
with **Edit designs**. Browser writes need CSRF.

| Operation | Does |
| --- | --- |
| `GET`, `POST` (the design itself) | Versions and who is editing; create a design from its files |
| `GET /versions/{v}/files`, `/outline`, `/elements`, `/search`, `/versions/{v}/changes` | Read it, whole or in small parts |
| `POST /operations`, `/versions` | Edit by operations, all or none; name the latest as the next `vN` |
| `PUT`, `DELETE /locks/{screen}` | Hold or release a screen |
| `GET /review` | Comments, decisions, sorted breaks and each screen's status |
| `POST /comments`, `PATCH`, `DELETE /comments/{id}`, `POST /comments/{id}/fix`, `/resolve`, `/reopen` | Comments; `fix` is for tokens |
| `POST`, `PATCH /comments/{id}/reply` | Reply, or reword your own reply while the comment is not resolved |
| `PUT`, `DELETE /decisions/{screen}` | Approve or withdraw: a screen, or one `state` of it |
| `POST /sorted`, `DELETE /sorted/{id}` | Answer what Break UI found |

`GET /api/v1/projects/{p}/events`, for a browser session, is a
[Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) stream that says when
something of the design changed: `design`, `review`, `comparisons` or `directions`, one word to a message.

`GET /api/v1/projects/{p}/sides` says whether a project has a design, screenshots or both. The
request and answer shapes are the `design-*` schemas.

## Review file

A project of screenshots has one review: every decision and comment, as
[`review-file.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/review-file.schema.json).
Read and write it through any of the project's revisions; `r` is a revision id or `latest`.

- With `Authorization: Bearer <token>` you act as that token's person, stored as `token:<id>`
  (writing needs **Comment and decide**). Without it,
  you need a browser session and act as the reviewer: `user:<id>` for the signed-in owner of
  a network installation, `local` on a loopback one. `admin`, written by earlier releases,
  is the owner.
- Every answer adds `people`, which names each actor in the review: `{ "name": "Ada Owner",
  "kind": "owner" }`, `Owner` (`local`), `CI upload · Ada Owner` or, for the former push token, `Agent (push token)`
  (`agent`), or `Former account`
  (`former`) for an account that no longer owns the installation. It never holds an email
  and is not stored; a `PUT` may leave it out.
- `ETag` is `"v<n>"`; `"v0"` means nobody has written the review yet. A `PUT` needs
  `If-Match` with the `ETag` you read. If the review changed since, the answer is
  409 `review_changed`; without `If-Match` it is 428 `precondition_required`.
- Only a token whose person may upload to the project moves a comment from `open` or
  `reopened` to `fixed`, with a `resolution` of `revision` (the label or id of a revision already
  pushed; the installation stores the id) and a one-line `note`. A session or a token adds
  comments, approves, and moves `fixed` to `resolved` or `reopened`, where the person's role is
  Reviewer or above. While a comment is open or reopened, its author (the same token or account)
  may change its `text`, leave it out to delete it, or move it to `resolved`; where it points
  never changes. A `decision` of `changes` is refused: add a comment instead. Anything else
  answers 422 `review_refused`.
- Every answer adds `statuses` (each case's `approved`, `changes`, `fixed` or `undecided`) and
  `you` (the actor reading). Both are ignored when written.
- The installation fills `at`, `by`, `resolvedAt`, `resolvedBy`, `decidedAt` and
  `decidedBy`; you may leave them out.
- At most 8 MiB, 50,000 comments and 4,000 characters per comment.

See [Resolve review comments](/guides/resolve-review-comments/) for the agent's loop.

## Comment export

The report that **Export comments** in Review copies or downloads is made by the
installation, so every client gets the same text. Both operations read the review and change
nothing: its version and `ETag` stay as they were. They need a browser session or a token with **read**.

`GET /api/v1/projects/{p}/comment-export?revision=r` (`r` is a revision id or `latest`) lists
the open and reopened comments
([`comment-export-response.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/comment-export-response.schema.json)):
`current` were made on revision `r`, `earlier` on any other, each in the review's case order.
`excluded` counts the fixed and resolved comments, which are never exported. Each item has
its `ref`, case, shot, revision (`id`, `label`), skin and viewport labels, `pin`, `status`,
`text`, its author's actor as `by`, and three flags: `removedRevision` (exported without a link), `missingCapture` (its
link opens the case without the shot) and `plainText` (a mention, link or image is kept as
plain text). `people` names each author, as in the review file.

For a design's comments, send `?version=v` (a version id or `head`) instead of `revision`, and
`direction` for a direction's. The list has the same shape: `revision` is the version (its `label`
is the version's name), `case` is `screen.state`, `component:<name>` or `stylesheet:<page>`, there
is no `shot`, and `at` has the screen, state, theme, viewport and profile. The `POST` body takes
`version` and `direction` the same way.

`POST /api/v1/projects/{p}/comment-export` with a token, or the CSRF header, and

```json
{ "revision": "latest", "comments": ["c-6f1d0a52-8b2e-4c11-9d07-3e5a1b2c4d6f"] }
```

([`comment-export-request.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/comment-export-request.schema.json),
1 to 1,000 different ids) answers `{ markdown, comments, cases, warnings }`
([`comment-export-report.schema.json`](https://github.com/beetlestance/beetle-design/blob/main/contracts/schemas/comment-export-report.schema.json)).
An id that is not an open or reopened comment of the project answers
400 `comments_not_exportable`.

- The report starts with `## Design review: <project>, revision <label>`, the count and "The
  links open Beetle Design and need access to it.", then a `### <case>` section per case
  with one item per comment: its reference, status, skin, viewport, pin, `by <name>`, the
  revision when it is not `r`, and **Open in Beetle Design**, then the comment text as a quote.
- A reference is `BD-` and the first 10 hex digits of the SHA-256 of the comment id: the
  same comment always has the same one, so a later report can replace an earlier one.
- Links use `BEETLE_DESIGN_ORIGIN` and open Review on the revision, case and shot the comment
  was made on. A comment whose revision was removed has no link; a shot missing from its
  revision links the case.
- Comment text stays plain: Markdown is escaped; mentions, URLs and issue numbers become code
  spans, so pasting the report notifies and links nothing.
- The report has no time: the same selection gives the same bytes.

## Token management

These need a browser session: no token can manage tokens. `POST /api/v1/tokens` takes
`{ name, permissions, days }` (`permissions` of `read`, `comment`, `upload`, `edit_designs`;
`days` 1 to 365, default 90) and answers 201 with the `secret`, shown only then. A permission the
role does not give is 403 `forbidden_role`; a person holds at most 50 live tokens (409
`token_limit`). `GET` lists live tokens, newest first, 100 a page (`cursor` from `next`).
`DELETE` revokes one (204, or 404 `token_not_found`). See [access tokens](/guides/push-token/).

## Import a .zip

`POST /api/v1/imports/{format}` takes one .zip and does the whole upload protocol below on
the installation. `format` is `bundle` (a folder with `manifest.json`) or `playwright` (a
Playwright run's JSON report and output folder, or its `*-snapshots` folders); any other
answers 400 `invalid_request`. The files may sit at the top of the archive or inside one folder.

```sh
curl --fail-with-body -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" \
  -H 'Content-Type: application/zip' --data-binary @bundle.zip \
  'http://127.0.0.1:4570/api/v1/imports/bundle?project=shop-app'

curl --fail-with-body -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" \
  -H 'Content-Type: application/zip' --data-binary @report.zip \
  'http://127.0.0.1:4570/api/v1/imports/playwright?dryRun=true'
```

| Query      | Means |
| ---------- | ----- |
| `project`  | Optional. The project id; else one is made from the product name. |
| `design`   | Optional, with `project`: the version of that project's design it was built from, such as `v3`. An unknown one answers 422 `design_version_unknown`. |
| `revision` | `playwright`: the revision label, 1 to 120 characters. Default `import-` and the UTC time, for example `import-20261216T044305Z`. A bundle's label is in its `manifest.json`, so a `bundle` import refuses it. |
| `dryRun`   | `true` runs every check and conversion, answers 200 with the counts and stores nothing. |
| `keep`     | `true`, with `dryRun=true` only: keeps the checked archive and answers `staged: { id, expiresAt }` (below). |

- The body is at most 4 GiB. A larger `Content-Length` answers 413 `body_too_large` at once.
- The archive meets the rules of **Upload a .zip**: no encryption, no ZIP64, no links, no
  absolute or `..` paths, no name twice in any case, at most 40,001 files of 40 MiB, 4 GiB
  unpacked, and nothing that unpacks to over 200 times its packed size above 1 MiB. A
  refusal answers 422 `archive_refused` with a sentence; a conversion problem answers 422
  `bundle_refused`.
- One import runs at a time. Another one meanwhile answers 409 `import_busy`; send it again.
- The answer waits until the archive is unpacked and stored, up to 30 minutes. It gives
  `archive` (`size`, `sha256`), `bundle` (product name and revision, cases, shots, boards,
  files and bytes) and `notes`. Unless it is a dry run, `upload` is `{ id, state }`: poll
  `GET /api/v1/uploads/{id}` (step 4 below) for the published revision. The import is listed
  under **Uploads** on Home like any upload.

### Publish a checked import

`POST /api/v1/imports/staged/{id}`, with no body, publishes a dry run sent with `keep=true`
without the archive being sent again; Home's **Upload a .zip** does this for Playwright
output. It answers 202 like an import, with `upload`. The id works once, for 15 minutes from the
check, with the project and revision the check named. A used or expired id answers 410
`staged_import_gone`, an unknown one 404 `staged_import_not_found` (a restart forgets every id),
and another import running 409 `import_busy`. At most three checks are kept; a fourth makes the
oldest answer 410. It needs what an import needs.

## Upload protocol

An upload has four steps. The browser's **Upload a .zip** follows them for a bundle, and any client
that wants to send only the files the installation lacks can too. For one request with a
.zip, use the import route instead.

### 1. Start

`POST /api/v1/uploads` with every file of the bundle:

```json
{
  "project": "shop-app",
  "files": [
    { "path": "manifest.json", "size": 2048, "sha256": "…" },
    { "path": "shots/dark/home-desktop.png", "size": 183204, "sha256": "…" }
  ]
}
```

`project` is optional; with it, `design` names the design version it was built from, such as `v3`. The list must include `manifest.json`. The body may be at most 9 MiB.
The answer gives the upload `id`, the hashes the installation does not have yet in
`missing`, the `chunkSize` in bytes (8 MiB), and `batch`: `{ bytes, files }`, the most bytes
in one batch body (8 MiB) and the most files in one batch (1,000). Send only the files in
`missing`: small ones in batches, large ones in chunks. The page puts
files up to 1 MiB in batches and keep four requests in flight.

### 2. Send batches and chunks

**Batches.** `POST /api/v1/uploads/{id}/batch` with `Content-Type: application/octet-stream`
and at most `batch.bytes` bytes. The body is big-endian: a 4-byte file count, then for each
file its SHA-256 as 32 raw bytes, its length as 4 bytes, and its bytes. The answer gives the
number of `files` and `bytes` stored.

- The lengths must add up to the whole body, with nothing left over. Each file must be in
  the upload's list, once per batch, with the size the list gives, and not empty. Otherwise
  the answer is 400 `invalid_batch` (or 404 `blob_not_in_upload`) and nothing is stored.
- Each file is checked against its SHA-256 as it is stored. A mismatch answers 422
  `hash_mismatch`; the files before it in the batch stay stored.
- Sending a batch again is safe: files already stored are accepted again.

**Chunks.**

`PUT /api/v1/uploads/{id}/blobs/{sha256}?offset=n` with `Content-Type: application/octet-stream`
and at most `chunkSize` bytes. `offset` is where the chunk starts in the file.

- The answer's `offset` is how many bytes have arrived. `complete` is true when the whole
  file has arrived and its SHA-256 matched.
- A chunk may start before the end of what has arrived. The overlap must match the bytes
  already received, or the answer is 409 `chunk_conflict`.
- A chunk that starts after the end answers 409 `offset_mismatch`. Send from the offset it names.
- If the finished file does not hash to its SHA-256, the answer is 422 `hash_mismatch` and the
  file is dropped. Send it again from offset 0.

### 3. Seal

`POST /api/v1/uploads/{id}/seal` when every file has arrived. Until then it answers
409 `upload_incomplete`.

The seal checks the manifest and the files at once. A problem answers 422 `bundle_refused`
with a sentence that names the file and the value found. Otherwise it answers
**202** with the state `checking`, and the installation decodes the images in the background.

### 4. Poll

`GET /api/v1/uploads/{id}` until the state is no longer `checking`. The command asks once a second.

| State      | Means                                                                       |
| ---------- | --------------------------------------------------------------------------- |
| `open`     | Files can still be sent. Also after a backend restart during checks: seal again to resume. |
| `checking` | Images are being decoded. `images` gives `checked` and `total`.             |
| `sealed`   | Published. `project` and `revision` with its `summary` of counts.           |
| `refused`  | Refused as a whole. `reason` says why.                                      |

```json
{
  "id": "6f1c…",
  "state": "sealed",
  "project": { "id": "shop-app", "name": "Shop app" },
  "revision": {
    "id": "…",
    "label": "1f2e3d4",
    "createdAt": "2026-12-13T05:00:00Z",
    "summary": {
      "cases": 12, "shots": 30, "skins": 1, "viewports": 2, "boards": 0,
      "scannedShots": 30, "findings": 4, "missingShots": 6
    }
  }
}
```

Pushing the same manifest again, in a new upload, publishes nothing new: the seal returns the
latest revision. Sealing an upload that is not `open` answers 409 `upload_closed`.
