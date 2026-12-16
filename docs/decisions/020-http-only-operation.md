# Decision 020: HTTP is the only interface

Status: accepted, 16 December 2026. Plan: [HTTP-only operation](https://github.com/beetlestance/beetle-design/blob/3b3802f67974a19bc21530762b33b2155290f9a9/docs/plans/active/http-only.md), shipped in 0.3.0.
Amends [013](013-compose-installation.md) (no `setup` service) and
[017](017-browser-zip-upload.md) (the server may unpack an archive, on one route).

## Decision

- Operators, CI and agents use the HTTP API or the web app only. There is no command-line
  client and no operator command; installing and upgrading is `docker compose up -d`.
- The backend migrates the database and installs the sample before it listens.
- The push token is created and replaced through the session-only push-token routes.
- `POST /api/v1/imports/{format}` accepts a .zip of a bundle, a Beetle Lab suite or a
  Playwright report, unpacks it with the browser reader's rules, converts it on the
  server and publishes it through the existing seal checks.

## Why

A command line means a second program to build, version, install and document, and a
Node checkout on every CI runner. One HTTP route lets any CI system import with `curl`.
The cost is the one decision 017 avoided: an archive parser on the server. It is
confined to one route, bounded the same way as the page's reader, and every file still
meets the push checks.
