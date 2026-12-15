# OIDC owner pilot

Status: active. This pilot adds an optional way for the owner of a
self-hosted Design installation to sign in through an OpenID Connect issuer.

## Installation and owner setup

- Keep the current loopback mode. Replace HTTPS pairing with OIDC that accepts an issuer URL, client ID, client secret, and
  initial owner email from the operator. Use independent credentials for
  each installation.
- Start with one owner. On the first successful sign-in, accept the configured
  email only if the issuer asserts `email_verified: true`. In one SQLite
  transaction, record the verified issuer and subject as the installation
  owner. Use that pair for subsequent logins. A later email match alone
  cannot replace an existing owner.
- Keep existing projects, revisions, reviews, blobs and CLI push credentials
  in their current stores. The owner gains access to the same installation
  data. Pairing credentials and existing paired or local browser sessions
  cannot grant access in OIDC mode.
- An installation can switch to loopback access by binding locally. Session
  credentials are bound to their access mode. An issuer change or owner transfer
  needs a separate operator recovery procedure.

## Login and sessions

- Use authorization code flow, PKCE with S256, state and nonce, and a maintained
  OIDC library. Use discovery from the configured issuer and validate the ID
  token and its issuer, audience and nonce. Use the fixed callback at
  `/api/v1/auth/oidc/callback` on the configured Design origin.
- Make login transactions short lived, single use and bound to the browser that
  started them. Keep provider tokens out of browser storage. On success reuse
  Design's existing session cookie and CSRF protection. Return to a validated
  same-origin Design path so deep links continue to work.
- Show a sign-in action on Home and preserve the return path from a review link.

## Pilot acceptance

- Run the pilot on a separate HTTPS origin or synthetic installation, using
  its own data and an isolated issuer client. Before using the pilot with a
  brokered identity, confirm that the configured issuer returns a verified
  email for that user.
- Verify the first owner sign-in and the next sign-in with the same subject.
  Verify rejection of a different account, an unverified email, a different
  subject with the same email, an expired or replayed transaction, and a
  callback from a browser that did not start sign-in.
- Verify an existing installation fixture keeps its projects and reviews, its
  CLI push credential still works, and old session cookies and pairing codes
  cannot open OIDC-protected routes. Verify loopback access separately.
- Verify an opt-in pilot release before scheduling any change to an existing
  installation.
