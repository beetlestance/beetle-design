# Security

Sessions, sign-in, roles, MCP sign-in and the supply chain. Code: `backend/src/adapters/http/session/`,
`adapters/http/oauth/`, `domain/oauth.ts`, `application/oauth-{clients,consent,exchange}.ts`,
`route-access.ts`, `member-routes.ts`, `organisation-routes.ts`, `upload-access.ts`, `token-routes.ts`, `session/bearer.ts`, `domain/access.ts`,
`domain/tokens.ts`, `application/sign-in.ts`, `application/token-auth.ts`,
`session/machine-keys.ts`, `session/machine-bearer.ts`, `application/service-accounts.ts`,
`bootstrap/config.ts`, `bootstrap/proxy-config.ts`, `adapters/http/client-address.ts`,
`adapters/http/agents/`. Archive and upload limits are in [imports](imports.md) and
[uploads](uploads.md).

## Sessions (decision 015)

- **Credentials**: a browser session, a [personal access token](#personal-access-tokens) or a
  [service account](#service-accounts)'s provider token. A request with `Authorization: Bearer`
  is checked as a token only, never its cookie. Another
  scheme, such as the Basic credentials of a proxy in front, is ignored: the session decides,
  with CSRF as always. A second `Authorization` header is 400. Every route but health, the OIDC
  routes and [MCP sign-in](#mcp-sign-in-oauth-21)'s public endpoints needs one of the two,
  and some need a session.
- **Local exchange**: `POST /api/v1/session` with `X-Beetle-Design: session`, the exact origin
  as `Origin` and `Sec-Fetch-Site: same-origin` mints a 256-bit token in `bd_session`
  (`HttpOnly`, `SameSite=Strict`, `Path=/api/`, `Secure` on HTTPS, 8 hours). Only its SHA-256
  is stored; the CSRF token is derived from it.
- **Writes** need `X-CSRF-Token` and the exact `Origin`; any `Sec-Fetch-Site` other than
  `same-origin` is refused; a cookie sent twice is ignored. The page keeps the CSRF token in
  memory only and asks for it once; a write refused `csrf_invalid` (another session replaced
  this one), or `session_required` on loopback, asks again and is sent once more (`app/api.ts`).
- **Access**: `BEETLE_DESIGN_ACCESS=local` (default) needs a loopback origin and bind;
  `network` needs an HTTPS origin and OIDC, and accepts browser sessions through OIDC only.
- **Rate limit**: 10 exchanges or sign-in starts per minute per address
  ([services](services.md#transient-state)). Which address: [client addresses](#client-addresses).

## Client addresses

Limits, sessions and audit rows use one address per request (`client`, `session/accounts.ts`):
the web container's `X-Real-IP`, which nginx overwrites with its caller's, else the socket's. An
MCP tool's inner request carries the address of the outer one.

`BEETLE_DESIGN_TRUSTED_PROXIES` (unset by default) names IP addresses or ranges of proxies in
front of the web container; a bad entry or a prefix of 0 stops startup. When it is set, the
backend resolves the address on each request before anything reads it
(`adapters/http/client-address.ts`): starting at the web container's caller, while the address is
trusted it takes the next `X-Forwarded-For` entry from the right. nginx appends its caller to the
header, so nothing left of the first untrusted address is read. An entry that is not an IP
address (a name, `unknown`, an address with a port or zone) ends the reading at the proxy that
sent it, so its visitors share its address. `X-Real-IP` and `X-Forwarded-For` from a visitor who
is not at a trusted address change nothing.

It rests on two things the backend cannot check. A trusted proxy appends to the header or
replaces it; one that passes it through lets visitors choose their address. And the backend is
reached only through the web container, as before: a direct caller sets `X-Real-IP` itself.
Anyone at a trusted address chooses their address too, so avoid ranges that hold visitors, and a
Docker gateway that others can come through.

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
Sign-in asks for `prompt=select_account`. **Sign-out** ends this installation's session, then goes to
`/api/v1/auth/oidc/sign-out`, which redirects to the provider's `end_session_endpoint`, when it has one, and back
to the origin's root (the client must allow that address). It sends the ID token as the hint, which
only the browser keeps (`bd_id_token`: `HttpOnly`, `Secure`, `SameSite=Strict`, that path, 8 hours);
without the cookie it goes straight to the sign-in page, so another site cannot sign anyone out.
When transient state is down, a browser navigation to start or callback is sent to the public web
page `/sign-in/unavailable` (code and optional same-site `return_to` only); API clients get the
JSON 503.

`BEETLE_DESIGN_OIDC_NAME` (optional, 1 to 40 characters once trimmed, else refused at start) is what the
sign-in button, Installation and the account menu call the provider, in place of the issuer's host.
`BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` optionally sends server-side requests for the
issuer's origin (discovery, token, keys) to a private origin, refusing its redirects; the
provider must still advertise the public issuer. `http://` there is for a trusted network.

## Accounts (decision 022)

- A service account writes as `service:<id>`, shown as "name (service account)".
- A person is `user:<16 hex of SHA-256 of issuer\nsubject>` (`users`), or `local`. A session
  records only the person; roles are read from the database on every request, so a change or a
  removal applies to the next one. A token writes as `token:<id>`; `token:push` is history from
  the former push token.
- A person's display name (`name`, else given and family name, else `preferred_username`,
  else the email's local part; cleaned, at most 120) and email are refreshed at each sign-in,
  from UserInfo when the ID token lacks them.
- Answers on review screens name actors through `people`, never emails: the person's name,
  `Owner`, a token as `name · person`, `Agent (push token)` (history) or `Former account`. Emails appear only in the member
  lists of the installation, an organisation and a project (each for its Admins) and the audit list.
- Session records keep times, a browser summary ("Firefox on macOS") and the client address
  (`X-Real-IP`, else the socket), listed by opaque id; another account's id is 404.

## Organisations and roles (decision 022, stage 3)

Organisations hold projects; every project is in exactly one. An installation has at least one.

| Role | Given on | May |
| --- | --- | --- |
| Owner | the installation | Everything; the only one who gives, changes or removes Admin anywhere |
| Admin | the installation | Everything on every organisation and project, except Admin roles and blocking an Admin: settings, any token, the members list, organisations, audit |
| Admin | an organisation or a project | Upload, import and edit designs; use and remove directions; rename the project, set its checks and remove it; manage its Reviewers and Viewers. An organisation's Admin also renames it, creates projects in it and manages its members |
| Reviewer | an organisation or chosen projects | Comment, resolve, reopen and decide |
| Viewer | an organisation or chosen projects | Read and export comments |

Every role on a project reads its [settings](web.md#project-settings-featuresproject-settings); its Admin changes them
(browser session only).

- A role on an organisation covers its projects, later ones too. When several roles apply to a
  project, the highest counts.
- Someone with no role signs in and sees nothing: no organisation, no project, and no token. A
  token's person with no role left has no access (401).
- A project or organisation the caller has no role in answers 404 (`project_not_found`,
  `organisation_not_found`), as one that does not exist, and is missing from lists;
  `/blobs/{sha256}` needs a visible project that names the blob; `/activity` lists only uploads
  into projects the caller uploads to, or for organisations they are Admin of, and names no
  organisation the caller does not see. The organisation an upload was started for counts only
  while its project does not exist or is still in it, so a project that moves takes its uploads
  with it. A person reading
  their own audit rows sees no project they have no role on.
- **Creating a project** (a first upload, import or design) needs the Owner, an installation
  Admin or the organisation's Admin. The upload records the organisation and is refused at
  publication if the project is in another one by then, or if whoever sealed or imported it may
  no longer publish there: their role, block, token or service account is read again in the
  publishing transaction. A kept import check is published only by whoever made it. Project ids
  are unique across the installation, so a new project's id being taken elsewhere answers 404
  `project_not_found`.
- **Moving a project** needs Admin of both organisations. Roles given on that project alone are
  dropped, so nobody carries access across; organisation roles follow the organisation. The
  preview names who gains, changes and loses, and the move revokes the tokens of anyone left
  with no role. A move that would drop another person's Admin role on the project alone is the
  Owner's (403 `owner_only`; the preview lists them as `needsOwner`), unless that person is Admin
  of the destination organisation too.
- Only an organisation with no project is deleted, and never the last one.
- Each route declares one permission and where it applies (`route-access.ts`); an undeclared
  route fails at startup. A refused role is 403 `forbidden_role`, before the CSRF check.
  A token is checked against its person's role the same way. Organisations, members and moves
  are changed in a browser session only.
- A request's session or token is checked when its headers arrive and, for a write, again once
  its body has. Changes to people, organisations, moves, tokens and service accounts are also
  judged on what the person holds in the transaction that writes them.

## Personal access tokens

- **One kind**: `bd_` and 256 random bits, stored as its SHA-256 only and answered once. It has a
  name, permissions, every project its person reaches, an expiry (90 days unless given, 365 at most), its last use
  to the minute and revocation. A person has at most 50 live tokens and makes at most 20 a minute.
- **Permissions**: **read** (always), **comment and decide** (comment, resolve, reopen, decide),
  **upload** (uploads, imports, the upload list) and **edit designs** (operations, versions,
  screen locks, starting and closing [directions](designs.md#directions)). Creating one asks only for what the person's role gives somewhere.
- **Reach**: on every request a token is its permissions within its person's current role on the
  project, so a role change narrows it at once: a Reviewer's token cannot upload or edit.
  Marking a comment fixed needs **comment and decide** and a person who may upload on that
  project. No token changes organisations or members, moves a project, or reaches tokens, sessions, the installation, audit, removal,
  choosing a direction or `/session`.
- **Managing** (`/api/v1/tokens`) needs a session: everyone their own; the Owner and Admins list
  everyone's (`?all=1`) and revoke any but the Owner's, which only the Owner revokes (403
  `owner_token`), and never see a secret.
- **Ending**: blocking a person, or any change that leaves them no role (removing a project and
  the upgrade to organisations included), revokes their tokens in the same transaction; giving
  access again does not restore them. A loopback installation has
  no members, so only the Owner's tokens work there.
- **Refusals**: 401 `token_required` or `token_invalid`, 403 `token_not_allowed`,
  `token_permission` or `forbidden_role`, 404 `project_not_found`; past 60 refusals a minute
  from one address with no token the installation knows, or of one known token, 429
  `too_many_attempts`; the two are counted apart. A valid request is never slowed by either.
- **The former push token** was migrated into a token named **Push token**, the Owner's, with
  all four permissions and the same secret, expiring 365 days after the upgrade.

After an unconfirmed token creation, check the refreshed token list. Revoke any newly
issued token whose secret was lost before creating a replacement. The form passes a confirmed
secret directly to the one-time display. It keeps no copy in the query cache. Session,
membership and service account changes refresh their lists after an uncertain response.

## Service accounts

Machines whose identity belongs to the sign-in provider. Beetle Design stores no secret for them.

- **On** only on a network installation whose `BEETLE_DESIGN_OIDC_API_AUDIENCE` is set and
  differs from `BEETLE_DESIGN_OIDC_CLIENT_ID`; otherwise a provider token is an unknown token.
- **Which path**: a Bearer that does not start `bd_` (or `bdp_`) and has the shape of a JWT
  of at most 8 KiB.
- **Verification**: header `typ`, when present, `JWT`, `at+jwt` or `application/at+jwt` (any
  case; some providers send none, any other value is refused); an asymmetric `alg` (RS, PS, ES, EdDSA;
  never `none` or HS); `iss` the configured issuer; `aud` containing the API audience; `exp`
  required, `nbf` honoured, both with 30 seconds of skew; a `sub`; no `nonce` or `at_hash` (an
  ID token is refused).
- **Keys**: read from the configured issuer's discovery document and its `jwks_uri` (https
  only), through the backchannel origin when set, at most 256 KiB each. A token naming any
  other issuer is refused before any request. Keys are kept 10 minutes; an unknown key reads
  them again, never twice within 30 seconds, failures included. While the provider does not
  answer, keys already read serve for up to an hour, then machines get 503
  `provider_unavailable`.
- **Registration** (`/api/v1/service-accounts`, installation Admin, session only): the subject
  at the configured issuer, a name, permissions, and optionally a client ID that the token's
  `azp` or `client_id` must equal. At most 100 live accounts, one per subject.
- **A person's token**: a subject that has signed in as a person is refused, at registration and
  on every request. That check works only when the provider gives a person the same `sub` for
  every client. With pairwise or sector subjects, a person's access token for the API carries a
  `sub` sign-in never saw: it is refused as unregistered and listed as seen, and an Admin could
  register it. The same holds for a person who never signed in. No claim tells them apart, so
  **register only subjects you recognise as your machine clients**: check the client ID
  (`azp` or `client_id`) the seen list shows, and set it on the account.
- **Powers**: **read** (always), **upload** and **edit designs**, on every project of the
  organisations the account names, or of every organisation, later ones too, with no role. It never comments, decides, resolves or fixes, creates no project (an upload or
  import must name an existing one) and reaches no members, organisations, tokens, service accounts,
  settings, sessions, removal or audit.
- **Changes** apply to the next request: disabled (403 `machine_disabled`), edited, or deleted.
  A deleted account keeps its name on what it did (the newest 1,000 deleted are kept). Last use
  is kept to the minute.
- **Seen**: a verified machine with no account gets 403 `machine_not_registered` and is listed
  with its subject, client ID and count, ready to register: at most 100, the oldest dropped
  first, none older than 30 days.
- **Refusals**: 401 `token_invalid`, 403 `machine_not_registered`, `machine_disabled`,
  `machine_client_mismatch`, `token_not_allowed`, `token_permission` or `forbidden_role`,
  404 `project_not_found`, 429 `too_many_attempts` past 60 a minute, counted apart for each
  account, each unregistered machine and each address sending unverifiable tokens. A valid
  request is never slowed. The raw token is never logged or stored.

## MCP

`/mcp` (`adapters/http/agents/`) is the API under another protocol, never a second way to the data.

- **Credential**: `Authorization: Bearer` only, a [personal access token](#personal-access-tokens)
  or a [service account](#service-accounts). A cookie is never read. Without a good token: 401
  with `WWW-Authenticate: Bearer resource_metadata="<mcp-origin>/.well-known/oauth-protected-resource/mcp"`,
  where [sign-in](#mcp-sign-in-oauth-21) starts.
- **Origin**: when sent, it must be exactly one of the [two addresses](#two-addresses-decision-028) (403 `origin_not_allowed`), and
  `Host` is checked as everywhere, so a web page cannot reach it, DNS rebinding included.
- **Every tool call** is one API request made in process with the caller's header and address:
  the route's permission, validation, refusals, audit rows and refusal limits are the API's.
  `tools/list` hides what the token and roles cannot use; hiding is not the check. A tool name is
  one of a fixed list, and only values matching an id's pattern go into a path, so no argument
  chooses another route. Nothing fetches a URL the client names.
- **Bounds**: 1 MiB per request, one JSON-RPC message (no batches), no session or stream (`GET`
  and `DELETE` answer 405). Refusals are limited per token, account and address as above; valid
  requests are not.
- What a result holds was written by people and agents; the client treats it as data.

## Two addresses (decision 028)

Everything a program calls is on `BEETLE_DESIGN_MCP_ORIGIN` (metadata, issuer, registration,
token, `/mcp`, the resource); sign-in, authorize and consent are on `BEETLE_DESIGN_ORIGIN`. Both
come from configuration, never from the request's `Host`. Unset, the first is the second. It is
for an installation whose web address has a sign-in proxy in front that programs cannot pass,
while the backend is also reachable at a private network name without it.

- **The setting**: `http` or `https`, scheme, host and port only, different from the web origin;
  loopback on a local installation. Its host is added to the accepted `Host` values.
- **What it does not change**: the same backend answers on both, with the same checks. The proxy
  in front of the web address is not there on the other one, so keep it on a network only
  agents' machines reach. Browser sign-in and browser writes need the web origin, and fail there.
- **Plain HTTP** sends tokens in clear; use it only where the network itself protects them, and
  some MCP clients refuse it.
- **A proxy that rewrites `Host`**: the backend cannot tell which address was used. Every address
  it answers with is still the configured one, and the `Host` it receives must be an accepted one.

## MCP sign-in (OAuth 2.1)

An MCP client given only the `/mcp` address gets a token after a person approves it in the
browser. Beetle Design is the resource and its own authorization server; the OpenID Connect
provider still signs the person in, and a local installation's Owner approves on the same screen.

- **Discovery** (public): protected resource metadata (RFC 9728) and authorization server
  metadata (RFC 8414). Every URL is one of the [two addresses](#two-addresses-decision-028), never
  from `Host` or a forwarded header: the issuer, resource, registration and token endpoint are on
  the MCP origin, the authorization endpoint and consent page on the web origin. No scopes are offered and `scope` is ignored: the person chooses the
  permissions on the consent screen.
- **Registration** (`POST /oauth/register`, RFC 7591) is open and grants nothing. Public clients
  only, no secret. 1 to 5 redirect URIs, each `https`, or `http` on `127.0.0.1`, `[::1]` or
  `localhost` with any port: printable ASCII of at most 512 characters, no fragment or
  credentials. The name is at most 80 characters, checked whole: no control, format, separator
  or blank-looking character, and no space but U+0020. 20 an hour per address. One address holds
  at most 20 clients that never received a token, losing its own oldest first. At 1,000 clients
  the oldest that never received a token and has no sign-in under way goes first; when there is
  none, 503. A client that received a token is never dropped for another. A client is removed 30 days after it registered, or after its last token
  expired, so a client signing in again when its token runs out is still known.
- **Authorization** (`GET /oauth/authorize`): nothing is redirected to unless the client is
  known and `redirect_uri` is one it registered: an `https` URI exactly; a loopback one
  (`127.0.0.1`, `[::1]`, `localhost`) on any port, with the same scheme, host, path and query
  (RFC 8252 §7.3). A `client_id` not of the shape registration issues is never looked up. `code`
  only, PKCE `S256` only; `resource`, when sent, must be `/mcp` on either address; `state` (printable
  ASCII, at most 1,024) goes back as sent, with `iss` (RFC 9207). Any other error is sent back only to a loopback URI, and shown
  for an `https` one: anyone may register one, so this is not an open redirect. The checked
  request is held server-side for 10 minutes under a random id (30 a minute per address; at
  most 20 pending per address and per client, their oldest dropped first and an address's own
  before others', and 1,000 in all), and the browser goes to `/consent?request=<id>`.
- **Consent** needs a browser session, and signing in returns to the same request. The answer
  (`POST /api/v1/oauth/requests/{id}`) needs CSRF and the exact `Origin`, carries only the
  decision and permissions, and works once. A person approves only what their role gives
  (403 `forbidden_role`): a Viewer only read, a Reviewer never upload or edit designs.
  Approving counts to the 20 new tokens a minute and the 50 live tokens.
- **Code and token**: the code is 256 random bits, stored as its SHA-256, good for 60 seconds
  and one use, bound to the client, redirect URI, challenge and resource. No token exists until
  `POST /oauth/token` (30 a minute per address) exchanges it with the right verifier. The token
  is an ordinary [personal access token](#personal-access-tokens) named "client name · MCP", for
  30 days, with the approved permissions still within the person's role; there is no refresh
  token. A wrong detail ends the code. Using a code again fails and revokes the token it made
  (remembered for 24 hours).
- **Threats**: the client's name is its own claim, so the screen marks it unverified and shows
  where it returns to. When that is not this computer, it also warns that a token goes to that
  host and ticks only **read**. A proxy that hides client addresses makes everyone share the
  per-address limits, unless it is [trusted](#client-addresses). Anyone can send a person a link for a client they registered; approving
  it gives them a token, so the screen says to approve only a sign-in one started oneself, the
  page cannot be framed, and every token is listed and revocable. A stolen code is useless
  without the verifier. No CORS header is sent, so a web page cannot register or read a token.
- **Audit**: client registered (repeats from one address with one name counted), consent given,
  consent refused (counted), token issued, and the revocation of a replayed code's token. No
  code, verifier or secret is logged or recorded.

## Joining and members

- **Admission** (`application/sign-in.ts`): the Owner first by issuer and subject; before an
  owner exists nobody else, and only with a verified email. Then everyone the provider signs in
  who is not blocked, with no role; the first sign-in is recorded. No mail is sent, and there
  are no invites or domain rules: with a provider that anyone may register at, anyone gets a
  row with no access.
- **Email** is matched only when the provider says it is verified (`email_verified`). A person
  with another email may join and can be given access by an installation Admin, who picks them
  from the members list.
- **Adding to an organisation**: an installation Admin picks any person; an organisation's Admin
  names an exact verified email. The lookup answers only whether that email can be added, so
  unknown, unverified, blocked, installation Admin and already a member read alike. An address
  that more than one account that is not blocked holds verified adds nobody, and reads the same:
  the installation picks one. Lookups and adds by email share a limit of 30 a minute per
  person. Roles on single projects are set for
  people already in the project's organisation.
- **Blocking** (installation) takes every role, ends the person's sessions and revokes their
  tokens in one transaction; unblocking gives nothing back. Only the Owner blocks an Admin of
  anything. Removing from an organisation takes the roles there and leaves the person signed in.
- **Removing a person** (installation; the Owner and Admins) is only for someone with no access,
  the blocked included; never the Owner or oneself. In one transaction it ends their sessions,
  revokes any tokens, clears the block and marks their row removed, so they are in no list, lookup
  or count. The row stays, so comments, decisions and audit rows keep their name. The next sign-in
  adds them again as new: no role, a new first-seen time.
- **Upgrading** from a release before organisations is done by release 0.95.0, which puts every
  project into one, "My organisation", and gives nobody more than they had.

## Audit

Sign-ins, first sign-ins, refusals, sign-outs, access and organisation changes, project moves, renames and settings, project and direction removals and token events go to
`audit_events`, which nothing edits. An access change and its row commit in one transaction. A
refused sign-in is stored without the email: only an HMAC of it, keyed with the OIDC client
secret, to count repeats within 24 hours in one row. Token rows record creation, revocation,
expiry (looked for daily), the first use of a UTC day from each address, and refused uses, with
the route pattern and reason; repeats within 24 hours are one counted row, and no secret or
request value is kept. Service accounts add access rows for being registered, changed,
disabled and deleted, and token rows for the first use of a UTC day from each address and for
refused uses; an unregistered machine's row names no
subject (its count is keyed by a hash). Rows are kept `BEETLE_DESIGN_AUDIT_DAYS` (default 180, 30 to 730) and
purged daily. `GET /api/v1/audit` shows the Owner and Admins every row and anyone else their own
sign-ins, sign-outs and token rows, including their tokens' use and another person's
revocation of their tokens (by name, without that person's address). Sessions ended by another
person's change are recorded as access rows, so they are not in anyone's own list.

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
