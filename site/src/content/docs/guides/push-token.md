---
title: Personal access tokens
description: Give CI, scripts and agents their own token with only the permissions they need.
sidebar:
  order: 12
---

CI, scripts and agents call the installation with a personal access token. A token acts as the
person who made it, on every project that person can reach, and never does more than their role
allows there.
**Upload a .zip** in the browser uses your session and needs no token.

## Create one

Open your account menu at the top right and select **Your tokens** (the Owner and
installation Admins find it as the **Tokens** tab of **Installation**). Select **Create token**, then:

1. Name it after what will use it. Its work is shown as that name and yours: "CI upload · Ada".
2. Choose when it expires: 30 days, 90 days or 1 year.
3. Tick what it needs. **Read** is always on.

| Permission             | Lets it                                                  |
| ---------------------- | -------------------------------------------------------- |
| **Read**               | Read projects, screenshots, designs and review comments  |
| **Comment and decide** | Comment, resolve, reopen and decide, under your name     |
| **Upload**             | Upload and import bundles (Admins)                       |
| **Edit designs**       | Create and change designs and directions (Admins)        |

Copy the token before closing the dialog: it is shown once, and the installation keeps only a
hash of it. A lost token is revoked and made again.

## Use it

Send it as a header, `Authorization: Bearer <token>`. To keep it off the command line and out of
logs, put the header in a file and give it to `curl` with `-H @file`:

```sh
(umask 077 && printf 'Authorization: Bearer %s\n' "$BEETLE_DESIGN_TOKEN" > auth.header)
curl -fsS -H @auth.header http://127.0.0.1:4570/api/v1/projects
curl -fsS -H @auth.header -H 'Content-Type: application/zip' --data-binary @my-bundle.zip \
  http://127.0.0.1:4570/api/v1/imports/bundle
```

## Revoke, expiry and roles

- **Revoke** stops a token at once. The Owner and Admins can see and revoke everyone's
  (**Everyone's**), and never see a secret. Only the Owner revokes the Owner's tokens.
- A token stops on its expiry date. The list marks one that has 14 days or less left.
- Removing a person revokes their tokens. Changing their role changes what their tokens can do
  from the next request: a Reviewer's token cannot upload or edit designs.
- A token cannot manage organisations, members, tokens, sessions or settings, move or remove a
  project, choose a direction or read the audit list.
- **Installation → Audit** lists tokens created, revoked and expired, the first use of each day
  from an address, and refused uses.

## If you used the push token

Upgrading turns it into a token named **Push token**, owned by the Owner, with all four
permissions and the same secret, so CI and agents keep working. It expires 365 days after the
upgrade: before then, create a token with only what that job needs, switch to it and revoke
**Push token**. Its earlier changes still show as **Agent (push token)**.

## Errors

| Code                | Means                                                                    |
| ------------------- | ------------------------------------------------------------------------ |
| `token_required`    | No token was sent.                                                       |
| `token_invalid`     | The token is wrong, revoked or expired, or its person has no access.     |
| `token_permission`  | The token lacks the permission this needs.                               |
| `token_not_allowed` | No token can do this; use the browser.                                   |
| `forbidden_role`    | The person's role does not allow it.                                     |
| `too_many_attempts` | Too many refused requests from this address; wait a minute.              |
