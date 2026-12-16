# Decision 024: Viewers come from an allow-list and read only

Status: accepted, 17 December 2026. Stage 2 of
[decision 022](022-identity-then-teams.md). Built as described in
[security](../system/security.md#viewers).

## Context

A network installation had one person in it, the owner. Reports exported for pull requests
([decision 021](021-comment-export-copy-first.md)) link back to Review, so the people they
are posted to need a way to open them without being able to change the review. Two designs
were prototyped: an Installation row with hidden write controls (A), and a People page with
disabled controls (B).

## Decision

- **Option A.** The owner keeps an allow-list on the Installation page, next to the provider
  and the push token: exact emails and `@domain` entries, at most 1,000. A people directory
  with per-person actions belongs to stage 3 and its own design.
- **Hidden, not disabled.** A Viewer's screens are the reference screens without the write
  controls, plus a quiet **Read only** note. Keys that would write say read only.
- **Strict matching.** Trim and ASCII lower case; domains as IDNA A-labels. A domain entry
  matches that exact domain, never a subdomain or a longer name. No wildcards, no `+tag` or
  dot folding. The provider must report the email as verified; a missing claim is false.
- **The owner first.** The owner is matched by issuer and subject before the list, is never
  an entry and cannot be demoted by one. Before an owner exists nobody else signs in.
- **Roles on every route.** Each session records its role at sign-in. Every route declares
  the roles it admits in one table, and the server refuses to start with an undeclared
  route; a Viewer's write answers 403 `forbidden_role` whatever the page shows.
- **Removal is immediate.** Removing an entry ends, in the same transaction, the sessions of
  the Viewers no remaining entry admits.

## Consequences

- Refusal cards name no email and do not reveal who is on the list: after an owner exists an
  unverified email is refused the same way for everyone.
- A Viewer sees only their own name and email; the list and the people who signed in through
  it are the owner's alone.
- Stage 3 (reviewers who comment, per-project access, an audit of access changes) builds on
  the role column and the route table rather than adding owner checks.
- Network only: on a local installation everyone at the machine is the owner.
