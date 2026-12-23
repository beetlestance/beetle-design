# Security

Sessions, sign-in, roles and the supply chain. Code: `backend/src/adapters/http/session/`,
`route-access.ts`, `member-routes.ts`, `domain/access.ts`, `domain/access-entries.ts`,
`application/sign-in.ts`, `bootstrap/config.ts`. Archive and upload limits are in [imports](imports.md) and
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
verified email equals `BEETLE_DESIGN_OIDC_OWNER_EMAIL` becomes the Owner (the one `users` row
with that role); after that only issuer and subject match. No route changes the owner: recovery
is clearing that role and the owner's sessions with the backend stopped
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

- A person is `user:<16 hex of SHA-256 of issuer\nsubject>` (`users`), or `local`. A session
  records only the person; roles are read from the database on every request, so a change or a
  removal applies to the next one. The push token writes as `token:push`.
- A person's display name (`name`, else given and family name, else `preferred_username`,
  else the email's local part; cleaned, at most 120) and email are refreshed at each sign-in,
  from UserInfo when the ID token lacks them.
- Answers on review screens name actors through `people`, never emails: the person's name,
  `Owner`, `Agent (push token)` or `Former account`. Emails appear only in the Owner's and
  Admins' member lists, a project Admin's member list and the audit list.
- Session records keep times, a browser summary ("Firefox on macOS") and the client address
  (`X-Real-IP`, else the socket), listed by opaque id; another account's id is 404.

## Roles (decision 022, stage 3)

| Role | Given on | May |
| --- | --- | --- |
| Owner | the installation | Everything; the only one who gives, changes or removes Admin |
| Admin | the installation or a project | Upload, import and edit designs; remove the project; manage its Reviewers and Viewers. On the installation also settings, push token, members and audit |
| Reviewer | every project or chosen ones | Comment, resolve, reopen and decide |
| Viewer | every project or chosen ones | Read and export comments |

- The highest role that applies wins. A role given to a person replaces what a domain rule
  gives them; an exact-email rule replaces a domain rule.
- A project Admin's changes apply to that project only. `/projects/{p}/members` writes one
  `grants` row, the person's on that project (a role, or `none` when it is taken away; for a
  pending invite, the invite's row), and never drops or edits a rule, makes a role the person's
  own or blocks anyone. A person left with no role anywhere is signed out; while a rule or a role
  of their own admits them they may sign in again and see nothing. Members and the project's
  list show `none`; setting a role on the project, or an installation-level change, clears it.
  A role set this way stays when the rule that admitted the person is removed.
- Withdrawing invites, blocking and removing people are installation Admin actions.
- Creating a project (a first upload or import) needs the Owner or an Admin of the
  installation. An Admin never changes the Owner or another Admin of any project.
- A project the caller has no role on answers 404 `project_not_found` and is missing from
  `GET /projects`; `/blobs/{sha256}` needs a visible project that names the blob; `/activity`
  lists only uploads the caller could make.
- Each route declares one permission and where it applies (`route-access.ts`); an undeclared
  route fails at startup. A refused role is 403 `forbidden_role`, before the CSRF check.
  Bearer tokens are not affected by roles: the push token works as before.

## Members and access rules (decision 024)

- **Access rules** (`/api/v1/access-rules`, network only): an exact email or `@domain`, as
  Reviewer or Viewer, on every project or chosen ones; at most 1,000; trimmed, ASCII lower
  case, domains as IDNA A-labels. Wildcards, a second `@` and the owner's email are refused.
  `@example.com` never matches a subdomain. No mail is sent. Projects created later are not
  added to chosen ones.
- **Admission** (`application/sign-in.ts`): the owner first by issuer and subject; before an
  owner exists nobody else. Then `email_verified` must be true (`email_unverified`), the
  person must not be blocked, and a rule or their own role must admit them (`not_allowed`),
  checked in the transaction that stores the session. Refusal cards name no email.
- **Removing** a member or a rule ends, in the same transaction, the sessions of those nothing
  admits any more; their next request answers 401 `session_ended`. A removed person whom a
  domain rule still matches stays blocked until allowed again. A role set for them on one
  project keeps them signed in when a rule is removed, on that project.
- Upgrading turns each former Viewers entry into a Viewer rule on every project, so nobody's
  access changes.

## Audit

Sign-ins, refusals, sign-outs, access changes and project removals go to `audit_events`, which
nothing edits. An access change and its row commit in one transaction. A refused sign-in is
stored without the email: only an HMAC of it, keyed with the OIDC client secret, to count
repeats within 24 hours in one row. Rows are kept `BEETLE_DESIGN_AUDIT_DAYS` (default 180,
30 to 730) and purged daily. `GET /api/v1/audit` shows the Owner and Admins every row and
anyone else their own sign-ins and sign-outs. Sessions ended by another person's change are
recorded as access rows, so they are not in anyone's own list. Token use is not audited yet.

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
