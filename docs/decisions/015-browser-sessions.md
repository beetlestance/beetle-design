# Decision 015: Browser sessions, one per client

Status: accepted, 13 December 2026.

## Decision

The viewer gets an administrator session through a same-origin exchange, as Beetle Lab
does, with three changes, because Beetle Design is meant to be shared with reviewers:

- **One session per client.** Each exchange mints a new random session (256 bits) and
  CSRF token. Only their SHA-256 hashes are stored. Logging out revokes that session only.
  Sessions last 8 hours from creation and are never renewed silently.
- **Automatic exchange only on loopback.** With the default local access, a browser on
  the installation's own origin gets a session by `POST /api/v1/session` with the custom
  header `X-Beetle-Design: session`, exact `Host` and `Origin`, and `Sec-Fetch-Site:
  same-origin`. A `GET` never mints a credential.
- **Network access needs pairing.** With `BEETLE_DESIGN_ACCESS=network` the origin must be
  `https://`, and the exchange also needs a pairing code that `setup pair` prints once.
  A code works once and expires after 10 minutes. The backend refuses to start with a
  non-loopback origin unless network access is chosen.

Every API route except health needs a session or the push token. Writes from the
browser also need the CSRF header and an exact `Origin`. The cookie is `HttpOnly`,
`SameSite=Strict`, `Path=/api/`, and `Secure` on HTTPS. Exchanges are limited per client
address (10 a minute), so one client cannot lock out another. No CORS.

## Why

Host, Origin and CSRF checks stop other websites from driving the API, but they do not
authenticate a client that reaches the port. On loopback the operating system user is
the boundary. Over a network, Beetle Lab treats the private network as the boundary,
which suits a tool one engineer uses; review links are shared more widely, so Beetle
Design asks each new browser to prove it was let in.

## Alternatives

- Beetle Lab's single shared session: rejected for the reasons above.
- Trust an authenticating proxy's user header: deferred. A client that reaches the
  web port directly could forge the header; it needs a proxy-only network to be safe.
- Passwords and accounts: no passwords; more people sign in through OpenID Connect, in the stages of [decision 022](022-identity-then-teams.md).
