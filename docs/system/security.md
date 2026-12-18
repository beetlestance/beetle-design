# Security as built

Status: current. Part of [what is built](README.md).

## Browser sessions

[Decision 015](../decisions/015-browser-sessions.md). Every browser route needs a session;
health needs neither. Upload and review.json routes take the push token or a session
([decision 017](../decisions/017-browser-zip-upload.md)): a request with `Authorization` is
checked as a token only; one with a cookie and no `Authorization` as a session.

- **Upload screenshots.** The page unpacks a bundle .zip itself. The reader refuses links, odd
  paths, duplicates, overlaps, encryption, ZIP64 and bomb-like sizes before sending, and
  every file then meets the push checks. Playwright output goes to the import route.
- **Imports.** `POST /api/v1/imports/{format}` is the one place the server unpacks an
  archive ([imports](imports.md)). Same credentials as uploads. The body is streamed to a
  task-owned folder under `staging/` (at most 4 GiB, refused early on `Content-Length`),
  one import at a time (`import_busy`). The reader is the page's, ported with its rules:
  no links, odd paths, duplicates in any case, overlaps, encryption or ZIP64; at most
  40,001 files, 40 MiB each, 4 GiB in all, no ratio over 200:1 above 1 MiB. Inflating
  stops at the declared size and the CRC-32 must match; the files are written only as new
  regular files inside that folder. Adapter reads stay inside it, and refusals name archive
  paths, never the data volume. The folder is removed afterwards and at the next start.
- **Batches.** `POST /api/v1/uploads/{id}/batch` is an upload route with the same
  credentials. Its body is split with exact bounds before anything is written, and each
  file is hashed and stored as a chunk is ([decision 018](../decisions/018-upload-batches.md)).

- **Local exchange.** `POST /api/v1/session` with `X-Beetle-Design: session`, the exact origin as
  `Origin` and `Sec-Fetch-Site: same-origin`. Each exchange mints a new 256-bit token in
  the `bd_session` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/api/`, `Secure` on HTTPS,
  8 hours). Only its SHA-256 is stored. The CSRF token is derived from the session token.
- **Writes** from a browser also need `X-CSRF-Token` and the exact `Origin`; any request
  with `Sec-Fetch-Site` other than `same-origin` is refused. A cookie sent twice is ignored.
- **Access.** `BEETLE_DESIGN_ACCESS=local` (default) needs a loopback origin and bind.
  `network` needs HTTPS and an OpenID Connect provider. A network installation accepts
  browser sessions through OIDC only. See [decision 019](../decisions/019-oidc-owner.md).
- **Network sign-in.** Authorization code with PKCE S256, state and nonce. The login
  transaction expires after five minutes, works once and is tied to a secure browser cookie.
  It waits in process memory, or in Redis when `BEETLE_DESIGN_REDIS_URL` is set, under the
  cookie's SHA-256 and taken atomically ([transient state](transient-state.md)).
  Design verifies the ID token and stores the verified owner's issuer and subject.
  `GET /api/v1/auth/oidc` is public: it gives only the issuer's host, the session length
  (8 hours) and whether an owner has signed in yet, for the sign-in page; never the client
  id, secret or owner email. A sign-in that does not finish redirects to the sign-in page
  with only a reason code (`sign_in`) and a same-site path (`return_to`): never an email, a
  provider error or a token.
- **Limits.** 10 session exchanges or sign-in starts per minute per address, counted together
  from the first attempt (in Redis when it is configured; while it does not answer, both answer
  503 `state_unavailable`). Local sessions and OIDC sessions use separate hashes. Cookies issued by earlier releases need a fresh sign-in.

### Accounts and sessions

[Decision 022](../decisions/022-identity-then-teams.md), stage 1
([retired plan](https://github.com/beetlestance/beetle-design/blob/63c76ca144f27d5253eb387561e5852bf9507e30/docs/plans/active/identity.md)). Each session records its
account: `user:<id>` on a network installation (16 hex digits of the SHA-256 of issuer,
newline, subject), `local` on a local one. Sessions from before schema 8 have no account and
belong to the owner. Each session also records its role, `owner` or `viewer` (schema 9;
older sessions are the owner's). The push token writes as `token:push`.

- **Owner profile.** Sign-in asks for the `openid email profile` scopes. Each owner sign-in
  stores a display name (`name`, else given and family name, else `preferred_username`,
  else the email's local part; control and direction characters removed, at most 120) and
  the verified email. Name claims missing from the ID token are read from UserInfo; a claim
  the provider stops sending keeps its stored value.
- **People.** Answers with review data name actors through `people`, never emails: the
  owner's display name, `Owner` for `local` and legacy `admin`, `Agent (push token)`, and
  `Former account` for an account that is not the owner.
- **Session records.** Created and expiry times, a browser summary of at most 60
  characters from the first 512 of `User-Agent` ("Firefox on macOS", else "A browser"), and
  the client address (`X-Real-IP` from the web proxy, else the socket's). Never a token or
  hash: sessions are listed by an opaque id.
- **Installation.** `GET /api/v1/installation` gives access, origin, provider host, issuer
  and client id (never the secret), the owner's name and email, whether a push token is
  set and when it was created. `GET /api/v1/sessions` lists this account's live sessions,
  newest first, at most 200 with the total. `DELETE /api/v1/sessions/{id}` and
  `DELETE /api/v1/sessions` (CSRF and exact `Origin`) end one or all of them; ending this
  browser's session clears its cookie. Another account's id answers 404.

### Viewers

[Decision 024](../decisions/024-viewers-allow-list.md) ([retired plan](https://github.com/beetlestance/beetle-design/blob/bae1cc397981e0275b45bb992fd3dcd057be853c/docs/plans/active/viewers.md)).
A network installation admits the owner plus the people an allow-list names, as Viewers.
Viewers open every project, shared link and review and export comments; they change nothing.

- **Allow-list.** The owner adds an exact email or an `@domain` (at most 1,000 entries) and
  removes them (`/api/v1/viewers`, CSRF on writes). Entries are trimmed and ASCII lower-cased;
  domains are stored as IDNA A-labels. Wildcards, an email with a second `@`, and the owner's
  own email are refused. A local installation has no allow-list (`viewers_need_network`).
- **Matching.** `@example.com` admits `x@example.com` only, never `x@sub.example.com` or a
  look-alike domain. Sign-in needs `email_verified: true`; a missing claim counts as false.
- **Admission.** The owner is matched first, by issuer and subject, so a matching entry never
  demotes the owner. Before an owner exists only the owner can sign in. After that an
  unverified email is refused with `email_unverified` whatever the list says, and a verified
  one that no entry admits with `not_allowed`; a refused account stores nothing. A Viewer
  admitted once is checked again at every sign-in, against the email the provider sends then.
- **Roles on routes.** `route-access.ts` names the roles of every route; registering a route
  without an entry fails at startup. A Viewer's session on an owner route answers 403
  `forbidden_role` before the CSRF check, so every write (uploads, imports, comments,
  decisions, removals, push token, installation, sessions, allow-list) is refused
  server-side. A Viewer reads and signs out.
- **Removal.** Removing an entry deletes, in the same transaction, the live Viewer sessions
  whose email no remaining entry admits. Their next request with the cookie answers 401
  `session_ended`, and the page returns to sign-in with that reason. A Viewer's new session is
  stored only if an entry admits the email in the transaction that stores it, so a sign-in that
  finishes while its entry is removed is refused with `not_allowed`.
- **Privacy.** A Viewer's session answer carries only that Viewer's own name and email. The
  allow-list, with the people who signed in through each entry, is the owner's alone.

### Owner binding and provider changes

`oidc_owner` holds one row: the owner's issuer and subject, with name and email. The first
sign-in whose verified email equals `BEETLE_DESIGN_OIDC_OWNER_EMAIL` exactly claims it; after
that only issuer and subject match. No route or command changes or removes it; recovery is
deleting that row and the `role = 'owner'` sessions with the backend stopped. Session hashes
include the configured issuer and client id (not the secret), so changing either ends every
session. Operator steps: [owner and provider operations](../../site/src/content/docs/guides/oidc-operations.md).

### Private OIDC origin

`BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` optionally routes server-side requests for the
configured issuer's origin to a private HTTP or HTTPS origin. Discovery, token exchange
and signing-key requests retain their path and query. Requests to other origins use their
original URLs. Design rejects redirects from the private origin.

The provider must advertise the configured public HTTPS issuer in discovery and tokens.
Browser authorization, callback URLs and token validation use the public configuration.
Setting an `http://` origin opts in to HTTP for those rewritten requests only, so use it
on a trusted private network. An HTTPS origin needs a trusted certificate valid for
its own address.

## Supply chain

- `.github/workflows/ci.yml` pins every action by commit SHA; checkouts keep no credentials
  and the workflow token is read-only. `npm ci --ignore-scripts` everywhere: `sharp` and
  `esbuild` ship prebuilt platform packages, so no install script runs.
- The `Dockerfile` pins base images by multi-arch digest (amd64 and arm64). Runtime images
  apply Alpine's published fixes at build time; the backend image has no npm, npx,
  corepack or yarn. The web image uses nginx mainline (1.31).
- `ci/supply-chain` (not a required check yet) runs `npm audit --omit=dev
  --audit-level=high`, writes a CycloneDX SBOM per image with a digest-pinned Trivy and
  uploads them as the `sbom` artifact, then fails on fixable HIGH or CRITICAL findings.
- Exceptions to that gate (CI and release) live in `.trivyignore.yaml`: each names exact
  package URLs and expires, and the SBOMs still list the finding. Today, on arm64 only and
  until 31 January 2027, because Alpine's aarch64 indexes have no fixed revision yet:
  CVE-2026-38754 (busybox 1.37.0-r32) and CVE-2026-124747 (busybox 1.37.0-r32 and 1.38.0-r9).
- `.github/dependabot.yml` proposes weekly updates for actions, npm packages and images.
- `@aws-sdk/client-s3` (exact version, bundled into `main.js` and `copy-blobs.js`) is loaded
  for every installation but sends requests only when `BEETLE_DESIGN_S3_BUCKET` is set
  ([storage](storage.md)). It reads credentials from the SDK's chain; the backend never logs them,
  an endpoint value or an SDK error message. `ci/s3` pins its MinIO image by digest in the
  workflow, which Dependabot does not update.
- `pg` (exact version, pure JavaScript; its optional native binding is never loaded) connects only
  when `BEETLE_DESIGN_POSTGRES_URL` is set, and any `sslmode` checks the certificate. The backend
  never logs the URL's user or password, or a server error message at startup, only codes.
  `ci/postgres` pins its PostgreSQL image by digest the same way.
- `@redis/client` (exact version, no dependencies, bundled into `main.js`) connects only when
  `BEETLE_DESIGN_REDIS_URL` is set. The backend never logs the URL's user or password, or a
  Redis error message, only codes. `ci/redis` pins its Valkey image by digest the same way.
