# Decision 019: OIDC for the installation owner

Status: accepted, 15 December 2026. Supersedes network pairing in decision 015.

Network access requires HTTPS and an operator-configured OpenID Connect issuer.
The first login proves control of the configured owner email with a verified claim.
SQLite records the issuer and subject, which are the identity for subsequent logins.
The installation remains the owner of projects, revisions, blobs and reviews.
The existing CLI push token keeps its scope.

Design creates its own browser session after verifying the OIDC login. The session
is scoped to the issuer and client. Loopback mode keeps its local exchange.
