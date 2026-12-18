---
title: Create or replace the push token
description: Every import from CI or an agent needs the push token. Create one, replace it, and send it.
sidebar:
  order: 4
---

CI and other integrations use the installation push token. **Upload screenshots** in the browser uses your session.

## Create or replace it

On Home, find **Push from a project** in **Add project** or on the first-run card.
Select **Manage push token**, then **Create push token** or **Replace push token**.
Copy and store the new token before closing the panel. It is shown once.

There is one token per installation. Replacing it immediately invalidates the
previous token. Update any integration using it. The installation stores only
the token's SHA-256.

On a server without a browser, a local installation (the default) gives a browser session
to `curl` on the same machine. Run this on the host; it prints the new token once:

```sh
origin=http://127.0.0.1:4570
jar=$(mktemp)
csrf=$(curl -fsS -c "$jar" -H "Origin: $origin" -H 'Sec-Fetch-Site: same-origin' \
  -H 'X-Beetle-Design: session' -H 'Content-Type: application/json' -d '{}' \
  "$origin/api/v1/session" | sed 's/.*"csrf":"\([^"]*\)".*/\1/')
etag=$(curl -fsS -b "$jar" -D - -o /dev/null "$origin/api/v1/push-token" | tr -d '\r' | sed -n 's/^etag: //Ip')
curl -fsS -b "$jar" -H "Origin: $origin" -H 'Sec-Fetch-Site: same-origin' -X PUT \
  -H "If-Match: $etag" -H "X-CSRF-Token: $csrf" "$origin/api/v1/push-token"
rm -f "$jar"
```

A network installation needs the owner's sign-in, so use **Manage push token** there.

See the [push token API](/reference/api/#push-token-management) for the HTTP operations.

## Use it

Every import, upload and `review.json` call from CI or an agent sends it as a header:
`Authorization: Bearer <token>`. To keep it off the command line and out of logs, put the
header in a file and give it to `curl` with `-H @file`:

```sh
(umask 077 && printf 'Authorization: Bearer %s\n' "$BEETLE_DESIGN_TOKEN" > auth.header)
curl -fsS -H @auth.header -H 'Content-Type: application/zip' --data-binary @my-bundle.zip \
  http://127.0.0.1:4570/api/v1/imports/bundle
```

## Errors

| Code             | Means                                     |
| ---------------- | ----------------------------------------- |
| `token_required` | No token was sent.                        |
| `token_invalid`  | The token is wrong or has been replaced. |
