---
title: Open from other machines
description: Turn on network access, put HTTPS in front, and pair each browser once.
sidebar:
  order: 5
---

By default an installation answers only on `127.0.0.1`, and a browser on that machine gets
a session without asking. To open it from other machines, turn on network access.

## Turn it on

1. Put a TLS reverse proxy in front of the web port, for example Caddy or nginx. It must
   pass the `Host` header through unchanged.
2. In `.env`:

   ```sh
   BEETLE_DESIGN_ACCESS=network
   BEETLE_DESIGN_ORIGIN=https://design.example.com
   ```

   Set `BEETLE_DESIGN_BIND` too if the proxy reaches the port over the network.
3. Run `docker compose up -d`.

Setup and the backend refuse to start with a non-loopback origin or bind unless
`BEETLE_DESIGN_ACCESS=network` is set, and refuse network access over plain `http://`.

## Pair a browser

Each new browser needs a one-time code. On the installation's machine:

```sh
docker compose run --rm setup pair
```

```text
Pairing code for one browser, valid until 2026-12-13T15:22:45.915Z (any earlier code stops working):

CPXKC-NJKKV-81FND
```

Open the installation in the browser and enter the code. Case, spaces and dashes do not
matter. A code works once and expires after 10 minutes. The browser then keeps its
session for 8 hours; after that, pair it again.

Signing out ends only that browser's session. Replacing the push token does not affect
browser sessions.
