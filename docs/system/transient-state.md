# Transient state

Pending OIDC sign-ins and the session-start rate limit, kept in process memory or, optionally,
in Redis. Code: `backend/src/ports/transient-state.ts`, `backend/src/adapters/transient/`,
`backend/src/bootstrap/transient-state.ts` and `redis-config.ts`. Plan:
[decision 026](../decisions/026-environment-configured-services.md).

## What it holds

| State | Lifetime | Default | With `BEETLE_DESIGN_REDIS_URL` |
| --- | --- | --- | --- |
| Pending sign-in: state, nonce, PKCE verifier, expiry, return address | 5 minutes, or until its callback | Process memory, at most 1,024 at once | `<prefix>:login:<SHA-256 of the login cookie>`, a hash with the state's SHA-256 and the login; Redis expires it with the login |
| Session starts per client address (`session-start`: local exchanges and sign-in starts) | 1 minute from the first attempt | Process memory | `<prefix>:rate:session-start:<address>`, a counter that expires with the window |

Browser sessions, the owner, Viewers and everything else stay in the database. Losing the
transient state (a restart without Redis, or a Redis flush) only means a sign-in that was under
way starts again; nobody is signed out. Nothing in Redis needs a backup.

## Settings

Setting the URL selects Redis. An empty value is unset, so Compose passes both names through
(`docker-compose.yml`, `.env.example`).

| Setting | Meaning |
| --- | --- |
| `BEETLE_DESIGN_REDIS_URL` | `redis://` or `rediss://` (TLS, certificate checked against Node's CA store): optional user and password, host, optional port (6379) and database number (`/0` to `/99`); no query. A standalone Redis or Valkey, or the primary of a replicated one; Redis Cluster is not supported |
| `BEETLE_DESIGN_REDIS_PREFIX` | Optional key namespace: segments of letters, digits, `.`, `_` and `-` joined by `:`, at most 100 characters. Default `beetle-design:<12 hex digits of the SHA-256 of BEETLE_DESIGN_ORIGIN>`, so two installations on one Redis never share keys. Requires the URL |

Use `rediss://` for anything beyond a private network: the password and sign-in secrets
otherwise cross it unencrypted. A server certificate from a private CA needs that CA in
`NODE_EXTRA_CA_CERTS` (a file mounted into the backend container); there is no option to skip
the check. The server needs `EVAL` (Lua scripts) and the `DEL`, `HSET`,
`HGET`, `INCR`, `PTTL` and `PEXPIRE` commands that the scripts call, on keys under the prefix.

## Startup

An invalid setting stops the backend (exit 2) with one line naming it; the message never
repeats the URL. Before it prepares the database, the backend connects and sends `PING`. A
refusal (`WRONGPASS`, `NOAUTH`, `NOPERM`, or a certificate that is not trusted, such as
`SELF_SIGNED_CERT_IN_CHAIN`) fails at once; anything else is tried twice, two
seconds apart, each connection waiting at most 5 seconds. Then it stops (exit 1) with the
setting, the scheme, host, port and database, and an error code (`ECONNREFUSED`,
`ERR_SSL_WRONG_VERSION_NUMBER`, `ConnectionTimeoutError`), never the user, password or an error
message. The log then says where the state is kept, with the prefix.

## Behaviour

- **Atomic.** Each operation is one Lua script. Starting a sign-in drops the browser's earlier
  login and stores the new one with its expiry. The callback takes the login only when the
  state's SHA-256 matches, and deletes it in the same script, so it is used at most once even
  with concurrent callbacks; a wrong state leaves it in place, as in memory. A rate-limit
  attempt is `INCR`, and the first attempt of a window sets its expiry. The callback also checks
  the stored expiry against the backend's clock.
- **Stored login is input.** A login read back from Redis is checked for shape and size; one that
  is not a login counts as no login (`sign_in=expired`).
- **Unavailable.** Commands fail at once while the client is disconnected and after 2 seconds
  without an answer. The routes that need the state (`POST /api/v1/session`,
  `GET /api/v1/auth/oidc/start` and `/callback`) then answer 503 `state_unavailable` with
  `Retry-After: 30`. Nothing falls back to memory. Every other route, signed-in browsers and
  push tokens keep working. A callback refused this way can be retried while its login lasts;
  a command that timed out may still have run, so that login may be gone and the browser signs
  in again. The client reconnects with backoff (at most 5 seconds apart) and logs one line when
  Redis stops answering and one when it answers again, with an error code only.
- **Shutdown.** `SIGTERM` closes the HTTP server, then the Redis connection, then the database.

## Checks

`backend/test/transient-state-contract.ts` is what both stores promise, including concurrent
callbacks and concurrent attempts against one limit. It runs against process memory and a Redis
double (`transient-state.test.ts`, with the settings and startup diagnostics), and against a real
server (`redis-integration.test.ts`, with `BEETLE_DESIGN_TEST_REDIS_URL` set, else skipped with
a message). `transient-state-http.test.ts` signs in through the routes with Redis and checks the
503 answers. CI's `ci/redis` job runs the integration suite against a digest-pinned Valkey; it is
not a required check.
