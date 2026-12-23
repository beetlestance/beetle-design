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
   access to the issuer's discovery, token and signing-key endpoints. It uses their HTTPS
   URLs by default. If the proxy also signs people in, it must let agents'
   [paths](/guides/connect-agent/#behind-a-proxy) through, or give agents a
   [second address](/guides/connect-agent/#when-the-proxy-cannot-let-agents-through).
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
If the email is not verified, or an account the owner has not allowed signs in, the sign-in
page says so and nothing is saved; **Use another account** asks the provider for its sign-in
form again.

To let other people in, open **Installation**, **Members**, **Invite by email**: an exact email,
or `@example.com` for everyone with an address at that domain (not its subdomains), as
Reviewer or Viewer, on every project or chosen ones. They sign in with the same provider and
need a verified email. Admin is given to a person after they have signed in. Removing a person
signs them out at once. See [roles](/guides/installation/#roles).

When upgrading an existing network installation, configure OIDC before starting
the new release. Projects, reviews, and access tokens stay in the data volume.
Each browser signs in again. A session lasts eight hours.

To give the installation a new owner, change the issuer, client or secret, or check an
upgrade, see [Recover the owner or change the provider](/guides/oidc-operations/).

To let scripts and CI call the API with their own provider identity, see
[service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts).

## Connect to the provider over a private network

When Design and its provider share a private network, set
`BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN=http://identity:8080` in `.env`. Use only
the scheme, hostname, and optional port. Design sends its server-side requests for
the issuer's origin to this address. Requests to any other origin keep their original
URLs.

Configure the provider to advertise the same stable public HTTPS issuer in its discovery
response and tokens, including when reached at the private address. Before enabling the
setting, check the provider's discovery document from inside the Design network and
confirm its `issuer` matches `BEETLE_DESIGN_OIDC_ISSUER`. Browsers keep using that issuer.

Use HTTP only on a trusted private network. For HTTPS, the provider needs a certificate
valid for the backchannel hostname or IP address.
