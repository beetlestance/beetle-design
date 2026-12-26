---
title: Keep sign-in state in Redis
description: Hold pending sign-ins and the sign-in rate limit in Redis or Valkey instead of the backend's memory.
sidebar:
  order: 23
---

While someone signs in, Design keeps a short-lived record of the sign-in until the provider
sends them back, and it counts sign-in attempts per address. By default both live in the
backend's memory, which is enough for one installation. Design can keep them in Redis or
Valkey instead. Signed-in browsers, projects and reviews stay in the database either way, so
Redis needs no backup.

## Set it up

1. Use a Redis or Valkey server (a standalone server or a primary; not Redis Cluster). It must
   allow Lua scripts (`EVAL`). Give Design a user that may use keys under its prefix.
2. Add the setting to `.env`:

   ```text
   BEETLE_DESIGN_REDIS_URL=rediss://design:password@cache.example.com:6380/0
   ```

   `rediss://` connects with TLS and checks the server's certificate; use it for anything
   beyond a private network. If the certificate comes from your own CA, mount the CA file
   into the backend container and point `NODE_EXTRA_CA_CERTS` at it. `redis://` connects
   without TLS. The number at the end picks the database (0 when left out).

3. Optionally set `BEETLE_DESIGN_REDIS_PREFIX`, such as `beetle-design:main`, to name the keys.
   Without it, Design derives a prefix from its address, so two installations sharing one
   server never share keys.
4. Run `docker compose up -d`. The backend log says
   `Sign-in transactions and rate limits are kept in Redis: rediss://cache.example.com:6380/0, prefix "…:"`.

Nobody is signed out by the switch. A sign-in that was half-way through when the backend
restarted just needs to start again.

## When it does not start

The backend stops with one line naming the problem:

- a setting that is malformed, such as
  `BEETLE_DESIGN_REDIS_URL must be a redis:// or rediss:// (TLS) URL`;
- a server it cannot reach, with the host and an error code, such as `ECONNREFUSED` when
  nothing listens there, `WRONGPASS` for a wrong user or password,
  `ERR_SSL_WRONG_VERSION_NUMBER` for `rediss://` against a server without TLS, or
  `SELF_SIGNED_CERT_IN_CHAIN` for a certificate Design does not trust.

It never prints the password.

## When Redis stops answering

Design does not fall back to memory. Until Redis answers again, starting a sign-in answers
"Sign-in is unavailable because the installation’s Redis is not answering. Try again in a
minute." Everyone already signed in keeps working, and pushes are not affected. Design
reconnects by itself and logs one line when Redis stops answering and one when it is back.
