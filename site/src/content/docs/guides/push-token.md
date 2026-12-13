---
title: Create or replace the push token
description: Every push needs a push token. Create one, replace it, and pass it to the command.
sidebar:
  order: 4
---

The browser uses a session of its own. Every upload needs the installation's push token.

## Create or replace it

In the folder where you started the installation:

```sh
docker compose run --rm setup token
```

```text
New push token (any earlier token stops working). It is shown once:

<token>
```

There is one token at a time. Running the command again replaces it, and the old token
stops working at once. The installation stores only the token's SHA-256, so a lost token
cannot be shown again: create a new one.

## Give it to the command

Set `BEETLE_DESIGN_TOKEN`:

```sh
export BEETLE_DESIGN_TOKEN=<token>
```

Or keep it in a file and pass `--token-file`:

```sh
node dist/cli/beetle-design.js push bundle ./my-bundle --to http://127.0.0.1:4570 --token-file ~/.beetle-design-token
```

Other clients send it as an HTTP header: `Authorization: Bearer <token>`.

## Errors

| Code             | Means                                     |
| ---------------- | ----------------------------------------- |
| `token_required` | No token was sent.                        |
| `token_invalid`  | The token is wrong or has been replaced. |
