# Security as built

Status: current. Part of [what is built](README.md).

## Browser sessions

[Decision 015](../decisions/015-browser-sessions.md). Every browser route needs a session;
health needs neither. Upload and review.json routes take the push token or a session
([decision 017](../decisions/017-browser-zip-upload.md)): a request with `Authorization` is
checked as a token only; one with a cookie and no `Authorization` as a session.

- **Upload a bundle.** The page unpacks the .zip itself. The reader refuses links, odd
  paths, duplicates, overlaps, encryption, ZIP64 and bomb-like sizes before sending, and
  every file then meets the push checks.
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
  Design verifies the ID token and stores the verified owner's issuer and subject.
  `GET /api/v1/auth/oidc` is public: it gives only the issuer's host, the session length
  (8 hours) and whether an owner has signed in yet, for the sign-in page; never the client
  id, secret or owner email. A sign-in that does not finish redirects to the sign-in page
  with only a reason code (`sign_in`) and a same-site path (`return_to`): never an email, a
  provider error or a token.
- **Limits.** 10 session exchanges or sign-in starts per minute per address. Local sessions
  and OIDC sessions use separate hashes. Cookies issued by earlier releases need a fresh sign-in.

### Accounts and sessions

[Decision 022](../decisions/022-identity-then-teams.md), stage 1
([retired plan](https://github.com/beetlestance/beetle-design/blob/63c76ca144f27d5253eb387561e5852bf9507e30/docs/plans/active/identity.md)). Each session records its
account: `user:<id>` on a network installation (16 hex digits of the SHA-256 of issuer,
newline, subject), `local` on a local one. Sessions from before schema 8 have no account and
belong to the owner. The role still comes from the credential: today only the owner holds a
session, and every browser route outside sign-in refuses any other account with 403
`owner_required`. The push token writes as `token:push`.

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
- `.github/dependabot.yml` proposes weekly updates for actions, npm packages and images.
