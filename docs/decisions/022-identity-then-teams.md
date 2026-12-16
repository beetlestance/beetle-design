# Decision 022: Real identity now, teams in stages

Status: accepted, 16 December 2026. Builds on [decision 019](019-oidc-owner.md).
Replaces the roadmap's "multi-user accounts are out of scope".

## Decision

Beetle Design is for teams. Access grows in three stages, each released on its own:

1. **Identity (D1).** Comments, decisions and resolutions record who made them: the
   signed-in owner's name from the identity provider, or `Owner` on a local
   installation, and `Agent (push token)` for the push token, in place of `admin`.
2. **Viewers (right after D1).** The owner allows more people by exact email or email
   domain, as Viewers: they sign in with the same OpenID Connect provider and can open
   every project and every shared link, read only. This is what makes exported links
   useful to the people who receive them.
3. **Team review (its own phase).** Reviewers who comment and decide, roles beyond
   Viewer, several reviewers' decisions on one case, per-person sessions, and the
   questions the D1 prototype raised (several owners, domain rules, agents per person,
   per-project access, an audit of who changed access).

Until stage 3, the installation has one owner who reviews. Nothing in stages 1 and 2
may assume it stays that way: actors are stored as identities, and access checks name
roles, not "the owner".

## Why

Decision 013 stored an actor on every review change so accounts would need no
migration, and decision 019 gave the owner a verified identity. Viewers come first
because they unblock comment export without settling how several reviewers' decisions
combine, which needs its own design.
