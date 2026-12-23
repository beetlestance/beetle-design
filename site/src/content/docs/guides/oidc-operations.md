---
title: Recover the owner or change the provider
description: What ties a network installation to its owner, how to give it a new owner, what changing the issuer, client or secret does, and how to let a machine in.
sidebar:
  order: 5
---

This page is for a network installation ([Open from other machines](/guides/network-access/)).
Design has no operator command for any of it: settings go in `.env`, and the one recovery
step that changes stored data is a short database edit, shown below.

## What ties the installation to its owner

The first sign-in that brings a verified email equal to `BEETLE_DESIGN_OIDC_OWNER_EMAIL`
(letter case aside) claims the installation. Design stores that account's issuer (the
token's `iss`) and subject (`sub`) as the owner, and keeps its name and email up to date at
each sign-in. From then on the owner is matched by issuer and subject only:

- The provider account can change its email, and it stays the owner.
- Changing `BEETLE_DESIGN_OIDC_OWNER_EMAIL` does not move ownership once an owner exists.
- A new account at the provider, even with the same email, is a different subject: it is
  not the owner. If an access rule admits its email it signs in with that role, otherwise it
  is refused.
- Nothing in the app moves ownership, and nothing removes it.

Tokens do not depend on sessions, so CI and agents keep working through everything on this
page. A token acts as its person: one whose person can no longer sign in keeps working until an
Admin revokes it under **Installation → Tokens**.

## Give the installation a new owner

Do this when the owner's provider account is gone (deleted, or recreated with a new subject),
or for an issuer change (below). It takes the Owner role away, ends the owner's browser sessions
and revokes the owner's [access tokens](/guides/push-token/), so the next qualifying sign-in
claims the installation again. Projects, revisions, reviews, and members' roles, sessions and
tokens are kept.

An owner's tokens belong to whoever is the owner, so without that step the new owner would get
the old owner's. The token named **Push token**, made from the former push token, is kept so CI
keeps pushing: if it may have leaked, revoke it too, under **Installation → Tokens** once the new
owner has signed in.

1. Set `BEETLE_DESIGN_OIDC_OWNER_EMAIL` in `.env` to the new owner's email, exactly as the
   provider will send it, and stop Design: `docker compose stop web backend`.
2. Back up, then reset, as below for your database.
3. Start Design (`docker compose up -d`) and sign in as the new owner before anyone else needs
   to: until an owner exists, only the configured email can sign in.

**SQLite** (the default). The backend image has Node but no `sqlite3` program, so each step
runs a short script in a one-off backend container. Show the current owner:

```sh
docker compose run --rm --no-deps -T backend node - <<'EOF'
const db = new (require('node:sqlite').DatabaseSync)('/data/backend/design.sqlite', { readOnly: true });
console.log(db.prepare("SELECT issuer, subject, name, email FROM users WHERE role = 'owner'").all());
EOF
```

Back it up to a new file next to it (this refuses to overwrite an existing file):

```sh
docker compose run --rm --no-deps -T backend node - <<'EOF'
const db = new (require('node:sqlite').DatabaseSync)('/data/backend/design.sqlite');
db.exec("VACUUM INTO '/data/backend/design.sqlite.before-owner-reset'");
EOF
```

Remove the owner, the owner's sessions and the owner's tokens in one transaction:

```sh
docker compose run --rm --no-deps -T backend node - <<'EOF'
const db = new (require('node:sqlite').DatabaseSync)('/data/backend/design.sqlite');
db.exec(`BEGIN IMMEDIATE;
  DELETE FROM sessions WHERE account IN (SELECT actor FROM users WHERE role = 'owner');
  UPDATE users SET role = NULL WHERE role = 'owner';
  UPDATE tokens SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE owner IS NULL AND revoked_at IS NULL AND how <> 'migrated';
  COMMIT;`);
EOF
```

To undo it, stop Design and copy `design.sqlite.before-owner-reset` back over `design.sqlite`.

**PostgreSQL** (with `BEETLE_DESIGN_POSTGRES_URL`). Back up the installation's schema with
`pg_dump --schema=design_main` (use your schema; the default is `public`), then run in `psql`:

```sql
BEGIN;
SELECT issuer, subject, name, email FROM design_main.users WHERE role = 'owner';
DELETE FROM design_main.sessions
  WHERE account IN (SELECT actor FROM design_main.users WHERE role = 'owner');
UPDATE design_main.users SET role = NULL WHERE role = 'owner';
UPDATE design_main.tokens
  SET revoked_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  WHERE owner IS NULL AND revoked_at IS NULL AND how <> 'migrated';
COMMIT;
```

After the reset:

- Comments, resolutions and decisions the previous owner account made stay, but show as
  **Former account**: an author is named by an id made from issuer and subject, and only the
  current owner's id shows the owner's name. Work from before identities shows the owner.
- Members keep their roles, sessions and tokens.
- CI or an agent that used one of the old owner's tokens stops: create it a new one.

## Change the issuer or the client ID

Design keys every browser session to `BEETLE_DESIGN_OIDC_ISSUER` and
`BEETLE_DESIGN_OIDC_CLIENT_ID` as configured. After a change to either, no earlier session
opens: every browser, whoever's, gets "Your session ended" and signs in again. The
old session records are never used again.

**Same issuer, new client ID.** The owner stays the owner if the provider gives the account
the same `sub` for the new client. Most do. Providers that issue a different subject per client
(pairwise subjects) do not: then give the installation a new owner as above.

**New issuer.** The stored owner names the old issuer, so the owner cannot sign in as owner at
the new one. Plan it as an owner reset:

1. Register the client at the new provider with the redirect URI below.
2. Stop Design, back up, and reset the owner (above).
3. Set `BEETLE_DESIGN_OIDC_ISSUER`, `BEETLE_DESIGN_OIDC_CLIENT_ID`,
   `BEETLE_DESIGN_OIDC_CLIENT_SECRET` and `BEETLE_DESIGN_OIDC_OWNER_EMAIL` in `.env`, start
   Design, and sign in as the owner first.

The issuer must be the provider's `issuer` exactly, as its discovery document gives it. Access
rules admit by email, so they keep working; each person is a new account at the new issuer, so
**Members** may list them once for each issuer, and roles given to a person must be given
again.
`BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` only changes where the backend reaches the provider: it
affects neither sessions nor the owner.

## Rotate the client secret

The secret is not part of any session or of the owner record. Create the new secret at the
provider, put it in `BEETLE_DESIGN_OIDC_CLIENT_SECRET` and run `docker compose up -d`; the
backend reads it at start. Then retire the old secret. Everyone stays signed in. A sign-in
that was half-way through while the backend restarted may have to start again (pending
sign-ins live in process memory unless [Redis](/guides/redis/) is set).

## Change the address (redirect URI)

The redirect URI is always `BEETLE_DESIGN_ORIGIN` followed by `/api/v1/auth/oidc/callback`.
Register the new one at the provider before changing the origin, then set
`BEETLE_DESIGN_ORIGIN` and run `docker compose up -d`. Browsers sign in again at the new
address, because their session cookie belongs to the old one. The owner and the access tokens do
not change; update the address integrations push to.

If programs cannot pass a sign-in proxy in front of that address, give them a second one, such as
a private network name without the proxy, with `BEETLE_DESIGN_MCP_ORIGIN`
([Connect an agent](/guides/connect-agent/#when-the-proxy-cannot-let-agents-through)). The redirect
URI stays on `BEETLE_DESIGN_ORIGIN`.

## Let a machine in with the provider (service accounts)

A script or CI job can call the API with its own provider identity instead of a personal
[access token](/guides/push-token/): the OAuth 2.0 client-credentials grant. Design stores no
secret for it, and it can read, upload and edit designs, never comment or decide. This needs
network access.

1. **Choose an audience** for Design's API, such as `beetle-design-api`. It must differ from
   the web client ID. At the provider, this is often called an API, a resource server or an
   audience.
2. **Create a confidential client** for the machine, one for each machine. Enable the
   client-credentials grant (sometimes "service account" or "machine-to-machine") and leave
   browser sign-in flows off.
3. **Make its access tokens carry the audience** in `aud`: depending on the provider, grant
   the client access to the API, add an audience mapper to the client, or send `audience` or
   `resource` with the token request. The access token must be a signed JWT (RS, PS, ES or
   EdDSA, not HS), with `iss` equal to `BEETLE_DESIGN_OIDC_ISSUER`, and `exp` and `sub` claims.
   A `typ` header is optional; if present it must be `JWT` or `at+jwt`. A provider that issues
   opaque access tokens cannot be used.
4. **Turn service accounts on.** Set `BEETLE_DESIGN_OIDC_API_AUDIENCE=beetle-design-api` in
   `.env` and run `docker compose up -d`.
5. **Call once**, which is refused but shows Design the machine:

   ```sh
   jwt=$(curl -fsS "$TOKEN_ENDPOINT" -u "$CLIENT_ID:$CLIENT_SECRET" \
     -d grant_type=client_credentials -d audience=beetle-design-api | jq -r .access_token)
   curl -sS -H "Authorization: Bearer $jwt" https://design.example.com/api/v1/projects
   ```

   `TOKEN_ENDPOINT` is `token_endpoint` in the issuer's
   `/.well-known/openid-configuration`. The answer is 403 `machine_not_registered`.
6. **Register it.** Open **Installation → Service accounts**, select **Register** beside the
   machine under **Seen, not registered**, name it and tick its permissions. (**Register
   machine** takes the `sub` by hand.) The same call now answers 200.

**Register only subjects you recognise as your machine clients.** Design refuses a subject that
has signed in as a person, but that only works when your provider gives a person the same `sub`
for every client. With pairwise or sector subject identifiers, a person's access token for this
audience has a `sub` sign-in never saw, so it appears under **Seen, not registered** like a
machine, and registering it would let that token in. The same holds for someone who never signed
in. Before registering, check that the client ID shown (the token's `azp` or `client_id`) is one
you created for a machine, and keep it on the account so no other client's token matches.

The permissions apply on every project that exists. A machine creates no project: create it
first, then name it, as in `/api/v1/imports/bundle?project=shop-app`. **Disable** or **Delete**
stops the machine on its next request; also remove or rotate the client at the provider. If
the answer stays 401 `token_invalid`, decode the access token and check `typ` (if any),
`iss`, `aud` and `exp`. Changing the issuer leaves registered accounts unmatched: register them again.

## Check an upgrade

Run this after each upgrade of a network installation, signed in as the owner. Keep the result
with the date, the release and the `version` and `schema` from `/api/v1/health`.

Before upgrading, note: the number of projects on Home; one review link with a comment,
such as `https://design.example.com/projects/shop-app/review?case=checkout`; and back up the
data volume (and the PostgreSQL schema, if used).

After `docker compose up -d`:

- [ ] `curl -fsS https://design.example.com/api/v1/health` gives the new version and schema.
- [ ] Open the noted review link in a fresh private window. The sign-in page appears; after
      signing in as the owner, the same case opens, not Home.
- [ ] Your account menu shows your name and email; **Installation** shows the same provider,
      issuer and client ID, and you as owner.
- [ ] Home lists the same projects; the noted case still has its comment, author and decision.
- [ ] **Installation → Tokens** still lists your CI's token. Its next push or a dry-run import
      (`?dryRun=true`, see the [API](/reference/api/#import-a-zip)) with the existing token
      succeeds; nothing is stored by the dry run.
- [ ] A Viewer, if you have any, can sign in and open the same link read-only.

No recorded run of this check against a production installation exists yet: it needs the owner
to sign in.
