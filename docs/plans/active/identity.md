# D1 identity

Status: active, 17 December 2026. Stage 1 of [decision 022](../../decisions/022-identity-then-teams.md).
Design: the approved prototype's `team-review`, `team-account`, `team-installation` and
`team-local` states ([design reference](../../design/README.md)).

## Outcome

Every comment, resolution and decision says who made it: the signed-in owner's name from the
identity provider, `Owner` on a local installation, or `Agent (push token)`. The owner sees
their account on Home and manages the installation, its push token and its browser sessions
on one page.

## Scope

- **Actors are identities.** A network session writes `user:<id>` (16 hex digits of the
  SHA-256 of issuer and subject), a local session `local`, the push token `token:push`.
  Stored `admin` stays valid and is read as the installation's owner. Roles still come from
  the credential, never from the actor.
- **People.** Every answer with review data carries `people`: each actor in it as
  `{ name, kind }`. Unknown accounts read "Former account". No email is ever in it.
- **Owner profile.** Each owner sign-in stores the display name and email from the provider's
  claims. Sessions record their account, a short browser summary and the client address.
  Schema 8; operators back up the data volume before upgrading.
- **Review** names the author of each comment, fix, resolution and decision.
- **Home account** in the right pill: name, email, provider, **Installation**, **Sign out**.
  The account stays on Home only, as prototyped: signing out from Review means going Home.
- **Installation** (`/installation`): access, sign-in provider, owner, push token, sessions
  with per-session **Sign out** and **Sign out everywhere**. `GET /api/v1/installation`,
  `GET /api/v1/sessions`, `DELETE /api/v1/sessions/{id}`, `DELETE /api/v1/sessions`.
- **Comment export** names each comment's author in the list and the report.

Viewers (stage 2) are out of scope.

## Acceptance

- Backend tests cover actor ids per credential, legacy `admin`, the `people` directory, owner
  profile claims and fallbacks, the migration from schema 7, the installation and session
  APIs with CSRF, and the browser summary.
- Web tests cover names in Review, the account menu, the Installation page and its sign-out
  flows, and authors in export.
- `npm run check`, `npm test` and `npm run build` pass; the changed Home baselines are listed.
- Shipped behaviour moves to [system](../../system/README.md) and this plan is retired.
