---
title: Open from other machines
description: Enable HTTPS and sign in through an OpenID Connect provider.
sidebar:
  order: 18
---

Design starts in loopback mode. To use it from other machines, set up an
OpenID Connect (OIDC) provider and put a TLS reverse proxy in front of Design.

1. Register a confidential web client with your OIDC provider. Enable authorization
   code flow and PKCE S256. For `https://design.example.com`, register the exact
   redirect URI `https://design.example.com/api/v1/auth/oidc/callback`. If the provider has a sign-out
   page of its own (Keycloak, for example), also register `https://design.example.com/` as the
   address it may return to after sign-out.
2. Configure the TLS proxy to preserve the browser's `Host` header. The backend needs
   access to the issuer's discovery, token and signing-key endpoints. It uses their HTTPS
   URLs by default. If the proxy also signs people in, it must let agents'
   [paths](/guides/connect-agent/#behind-a-proxy) through, or give agents a
   [second address](/guides/connect-agent/#when-the-proxy-cannot-let-agents-through).
   An open design hears of changes over a long request, `/api/v1/projects/…/events`. A proxy that
   buffers answers or ends long ones should pass that path on as it comes and leave it open for at
   least a minute and a half. If it does not, pages still work and ask every few seconds instead.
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

The sign-in button and Installation name your provider's host. For a name people know, set
`BEETLE_DESIGN_OIDC_NAME`, such as `Example SSO` (1 to 40 characters).

Open Design and select **Sign in with** that name. The first sign-in must use the configured email
and your provider must report it as verified. Design then remembers the provider's
stable account ID. Changing the email setting later does not transfer ownership.
Before the owner has signed in, any other email, or an email the provider has not verified, is
refused; so is a blocked person later. The sign-in page says so and nothing is saved; **Use another account** signs out of the
provider, so that another can be chosen.

**Sign out** also ends the provider's own session in this browser, when the provider has a page for
that (`end_session_endpoint`). Other products that use the same provider then ask for sign-in too. The
next sign-in asks which account to use.

To let other people in, send them the installation's address. They sign in with the same
provider, which must allow them, and see **No access yet** until you open **Installation**,
**Members** and select **Give access**. There are no invitations. Removing someone or blocking
them takes effect at once. See [roles](/guides/installation/#roles).

If your provider lets anyone register or sign in (a public Google or GitHub connection, or open
self-registration), anyone can appear in **Members** with no access. They see no project, but the
list fills with strangers: restrict who the provider lets in if that matters.

When upgrading an existing network installation, configure OIDC before starting
the new release. Projects, reviews, and access tokens stay in the data volume.
Each browser signs in again. A session lasts eight hours.

To give the installation a new owner, change the issuer, client or secret, or check an
upgrade, see [Recover the owner or change the provider](/guides/oidc-operations/).

To let scripts and CI call the API with their own provider identity, see
[service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts).

## Behind a proxy: each visitor's address

Behind a proxy, every visitor reaches Design from the proxy's address. The limits per address
(10 sign-ins a minute, MCP client registrations and sign-ins waiting for approval, refused
tokens) then apply to everyone together, and **Sessions** and **Audit** show the proxy's address.
To have Design read each visitor's own address from the proxy, name the proxy in `.env` and run
`docker compose up -d`:

```sh
BEETLE_DESIGN_TRUSTED_PROXIES=192.0.2.10
```

The value is one or more IP addresses or ranges, separated by commas, such as
`192.0.2.10,198.51.100.0/24`. A bad value stops the backend at startup with a message that names
the setting. Unset, nothing is read from the proxy.

- **Use the address the web service sees**, which is not always the proxy's own. It starts each
  line of `docker compose logs web`. A proxy on the same machine as Docker usually appears as the
  Docker network's gateway.
- **The proxy must add the caller's address to `X-Forwarded-For`, or replace the header with it**,
  as an IP address without a port. A proxy that passes on the header as the visitor sent it lets
  every visitor choose their address. A load balancer that only forwards TCP adds nothing: do not
  name it.
- With several proxies in a row, name each of them. The header is read from the right, only as far
  as the addresses named: what a visitor wrote themselves is never reached.

**Name only your proxies.** Anyone who can call the web service from a trusted address can put any
address in the header. They can then pass the per-address limits by sending a new one each time,
use up another person's limit, and record a false address in **Sessions** and **Audit**. In
particular:

- A range that also holds visitors, such as a whole office or private network, lets those visitors
  do this.
- When the gateway is trusted, so is every program on the machine that can reach the port. Some
  Docker setups, Docker Desktop among them, show the gateway as the address of every connection:
  keep `BEETLE_DESIGN_BIND` on loopback or close the port to everyone but the proxy.
- A second address for agents that does not go through the proxy stays as safe as before, as long
  as agents do not call from a trusted address.

Sign-in itself does not depend on the address: a false one gives no access.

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
