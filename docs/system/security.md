# Security

Sessions, sign-in, roles and the supply chain. Code: `backend/src/adapters/http/session/`,
`route-access.ts`, `allow-list-routes.ts`, `domain/people.ts`, `domain/viewer-entries.ts`,
`bootstrap/config.ts`. Archive and upload limits are in [imports](imports.md) and
[uploads](uploads.md).

## Sessions (decision 015)

- **Credentials**: upload, import, review.json and the design editing routes take the push
  token or a session; a
  request with `Authorization` is checked as a token only. Every other route but health and
  the OIDC routes needs a session.
- **Local exchange**: `POST /api/v1/session` with `X-Beetle-Design: session`, the exact origin
  as `Origin` and `Sec-Fetch-Site: same-origin` mints a 256-bit token in `bd_session`
  (`HttpOnly`, `SameSite=Strict`, `Path=/api/`, `Secure` on HTTPS, 8 hours). Only its SHA-256
  is stored; the CSRF token is derived from it.
- **Writes** need `X-CSRF-Token` and the exact `Origin`; any `Sec-Fetch-Site` other than
  `same-origin` is refused; a cookie sent twice is ignored.
- **Access**: `BEETLE_DESIGN_ACCESS=local` (default) needs a loopback origin and bind;
  `network` needs an HTTPS origin and OIDC, and accepts browser sessions through OIDC only.
- **Rate limit**: 10 exchanges or sign-in starts per minute per address
  ([services](services.md#transient-state)).

## Network sign-in (decision 019)

Authorization code with PKCE S256, state and nonce; the login transaction lasts 5 minutes,
works once and is tied to a secure cookie. The ID token is verified; the first sign-in whose
verified email equals `BEETLE_DESIGN_OIDC_OWNER_EMAIL` claims `oidc_owner` (issuer, subject,
name, email); after that only issuer and subject match. No route changes the owner: recovery
is deleting that row and the owner sessions with the backend stopped
([operator guide](../../site/src/content/docs/guides/oidc-operations.md)). Session hashes
include issuer and client id, so changing either ends every session.

`GET /api/v1/auth/oidc` is public: issuer host, session length and whether an owner exists,
never client id, secret or email. A failed sign-in redirects with only a reason code
(`sign_in`) and a same-site `return_to`.
When transient state is down, a browser navigation to start or callback is sent to the public web
page `/sign-in/unavailable` (code and optional same-site `return_to` only); API clients get the
JSON 503.

`BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` optionally sends server-side requests for the
issuer's origin (discovery, token, keys) to a private origin, refusing its redirects; the
provider must still advertise the public issuer. `http://` there is for a trusted network.

## Accounts (decision 022)

- Each session records its account (`user:<16 hex of SHA-256 of issuer\nsubject>` or `local`)
  and role (`owner` or `viewer`); the push token writes as `token:push`.
- The owner's display name (`name`, else given and family name, else `preferred_username`,
  else the email's local part; cleaned, at most 120) and email are refreshed at each sign-in,
  from UserInfo when the ID token lacks them.
- Answers name actors through `people`, never emails: the owner's name, `Owner`,
  `Agent (push token)` or `Former account`.
- Session records keep times, a browser summary ("Firefox on macOS") and the client address
  (`X-Real-IP`, else the socket), listed by opaque id; another account's id is 404.

## Viewers (decision 024)

- **Allow-list** (`/api/v1/viewers`, network only, else `viewers_need_network`): exact emails
  or `@domain`, at most 1,000, trimmed, ASCII lower case, domains as IDNA A-labels. Wildcards,
  a second `@` and the owner's email are refused. `@example.com` never matches a subdomain.
- **Admission** (`session/admission.ts`): the owner first by issuer and subject; before an
  owner exists nobody else. Then `email_verified` must be true (`email_unverified`) and an
  entry must admit the email (`not_allowed`), checked at every sign-in and again in the
  transaction that stores the session. Refusal cards name no email.
- **Roles**: a Viewer on an owner route gets 403 `forbidden_role` before the CSRF check.
- **Removal** ends, in the same transaction, the Viewer sessions no entry still admits; their
  next request answers 401 `session_ended`.
- A Viewer's session answer carries only their own name and email.

## Supply chain

- Workflows pin actions by commit SHA, keep no checkout credentials and use a read-only token.
  `npm ci --ignore-scripts` everywhere.
- The `Dockerfile` pins base images by multi-arch digest; runtime images apply Alpine fixes at
  build; the backend image has no npm, npx, corepack or yarn; the web image uses nginx mainline.
- No audit or vulnerability scan; each release attaches CycloneDX SBOMs. Dependabot proposes
  weekly updates.
- `@aws-sdk/client-s3`, `pg` (pure JavaScript) and `@redis/client` are pinned exactly, bundled
  into `main.js`, and connect only when their setting is set. Credentials, URLs and server
  error messages are never logged, only codes.
