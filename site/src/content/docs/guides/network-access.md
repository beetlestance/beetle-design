---
title: Open from other machines
description: Enable HTTPS and sign in through an OpenID Connect provider.
sidebar:
  order: 5
---

Design starts in loopback mode. To use it from other machines, set up an
OpenID Connect (OIDC) provider and put a TLS reverse proxy in front of Design.

1. Register a confidential web client with your OIDC provider. Enable authorization
   code flow and PKCE S256. For `https://design.example.com`, register the exact
   redirect URI `https://design.example.com/api/v1/auth/oidc/callback`.
2. Configure the TLS proxy to preserve the browser's `Host` header. The backend needs
   outbound HTTPS access to the issuer, token endpoint and signing keys.
3. Set these values in `.env` and run `docker compose up -d`.

   ```sh
   BEETLE_DESIGN_ACCESS=network
   BEETLE_DESIGN_ORIGIN=https://design.example.com
   BEETLE_DESIGN_OIDC_ISSUER=https://identity.example.com/realms/example
   BEETLE_DESIGN_OIDC_CLIENT_ID=design
   BEETLE_DESIGN_OIDC_CLIENT_SECRET=your-client-secret
   BEETLE_DESIGN_OIDC_OWNER_EMAIL=owner@example.com
   ```

   Set `BEETLE_DESIGN_BIND` if the proxy connects over the network.

Open Design and select **Sign in with** your provider's host. The first sign-in must use the configured email
and your provider must report it as verified. Design then remembers the provider's
stable account ID. Changing the email setting later does not transfer ownership.
If the email is not verified, or another account signs in, the sign-in page says so and
nothing is saved; **Use another account** asks the provider for its sign-in form again.

When upgrading an existing network installation, configure OIDC before starting
the new release. Projects, reviews, and the CLI push token stay in the data volume.
Each browser signs in again. A session lasts eight hours.
