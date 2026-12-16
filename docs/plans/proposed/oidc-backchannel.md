# Optional OIDC backchannel origin

Status: proposed, 16 December 2026.

## Outcome

A self-hosted Design and its identity provider may share a private network on which the
provider's public address is not reachable, or is slower to reach. An operator can give
Design a private origin for its own server-side OIDC requests: discovery, token
exchange and signing keys. Browsers keep the public issuer. Sign-in, callback URLs,
sessions and owner binding behave exactly as they do now.

## Setting

| Setting | Meaning |
| --- | --- |
| `BEETLE_DESIGN_OIDC_BACKCHANNEL_ORIGIN` | Optional. An origin only: `http://` or `https://`, host, optional port. Server-side requests to the issuer's origin go here instead. |

Startup refuses the setting, with a sentence naming it, when it has a path other than
`/`, a query, a fragment or credentials, or a scheme other than HTTP or HTTPS. Unset,
nothing changes.

## Behaviour

- **Only the issuer's origin is rewritten.** A server-side request whose URL has the
  same origin as `BEETLE_DESIGN_OIDC_ISSUER` goes to the backchannel origin with the
  same path and query. A URL on any other origin, such as a `jwks_uri` on a separate
  host, is fetched unchanged.
- **Browsers never see it.** The authorization URL, the issuer and the callback URL come
  from the configured issuer. The backchannel origin never appears in a page, a redirect
  or a log line meant for users.
- **Validation stays bound to the public issuer.** Discovery's `issuer`, the ID token's
  `iss` and `aud`, nonce, state, PKCE and signatures are checked exactly as now. A
  provider answering through the backchannel with another issuer fails sign-in.
- **The provider must report its public issuer.** Many providers build the issuer from
  the request's host. Design sends the public issuer's host in the `Host` header on
  backchannel requests if the HTTP client allows it. Otherwise the operator fixes the
  provider's public hostname in the provider's own configuration. The guide says which
  applies and how to check it.
- **No redirects off the backchannel.** A redirect answer from the backchannel origin is
  not followed; the request fails with a logged reason.
- **HTTP only for the backchannel.** Plain HTTP is allowed for requests to the backchannel
  origin alone, for a trusted private network. Every other OIDC request still requires
  HTTPS. An `https://` backchannel needs a certificate valid for the backchannel host;
  Design does not check it against the public name.
- **Implementation.** `openid-client` accepts a custom fetch. The adapter in
  `backend/src/adapters/http/session/oidc-client.ts` passes one that rewrites matching
  URLs. It also allows insecure requests only when the rewritten URL is `http://` on the
  backchannel origin.

## Checks

- **Configuration tests:** an origin with a path, a query, a fragment, credentials or
  another scheme is refused. HTTP and HTTPS origins with ports are accepted.
- **A synthetic provider on a private origin:** discovery, token exchange and
  signing-key verification succeed. The browser's authorization URL still points to
  the public issuer.
- **Failure tests:**
  - a discovery `issuer` other than the public issuer fails sign-in;
  - an unknown signing key fails sign-in;
  - a redirect from the backchannel is not followed;
  - a `jwks_uri` on another origin is fetched unchanged.
- **Unset:** with the setting unset, the existing OIDC tests pass unchanged.
- **Real provider:** before this ships, one manual sign-in through the backchannel,
  against a provider behind the same private network.

## Documentation

- `docs/system/security.md`: the setting, what it rewrites and what stays bound to the
  public issuer.
- The network-access guide (`site/src/content/docs/guides/network-access.md`): when to
  use it, and how to make the provider report its public issuer.
- CHANGELOG under Unreleased.
