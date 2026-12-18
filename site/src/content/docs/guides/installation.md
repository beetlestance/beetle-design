---
title: Manage the installation
description: See who made each comment and decision, and manage the installation, its push token and the browsers signed in.
sidebar:
  order: 9
---

Beetle Design has one owner. On a network installation it is the account that first signed
in with `BEETLE_DESIGN_OIDC_OWNER_EMAIL`; on a loopback installation it is anyone at the
machine, named **Owner**.

## Who did what

Review names who made each comment, fix, resolution and decision:

- A comment shows its author's avatar and name.
- A fix says "Fixed in 1.2.0 by Agent (push token): the note". Agents and CI that use the
  [push token](/guides/push-token/) appear as **Agent (push token)**.
- A resolved comment adds "Resolved by Ada Owner" with the date; a decision says "Approved by
  Ada Owner" or "Changes requested by Ada Owner".

The name is the one your identity provider sends at sign-in (its `name` claim, else given and
family name, else the user name, else the part of the email before `@`). It is updated each
time you sign in. Comments made before this release show the owner. An account that no
longer owns the installation shows as **Former account**; emails are never shown on review
screens. [Comment export](/guides/review-cases/#export-comments) names each author the same way.

## Your account

Home shows your account at the top right. Select it to see your email, the provider you signed
in with, **Installation**, and **Sign out**, which ends this browser's session. A loopback
installation shows **Owner** and has no sign-out. A Viewer's menu says **Viewer** and has
only **Sign out**.

## Viewers

On a network installation, Viewers are people the owner lets read. They open every project,
shared link and case, and export comments. They cannot comment, resolve, approve, request
changes, upload or remove: those controls are hidden, a **Read only** note says why, and the
server refuses the writes too. A Viewer sees only their own name and email.

## The Installation page

**Installation** (`/installation`) shows, for the owner only:

- **Access:** network or local, and the installation's address.
- **Sign-in provider:** the provider's host, issuer and client ID (never the secret).
- **Owner:** the name and email from the last sign-in. Ownership is tied to the provider
  account, so changing the email setting later does not move it.
- **Viewers:** who may sign in to read. Add an exact email (`ada@example.com`) or a domain
  (`@example.com`: that domain only, not `team.example.com`). Each entry lists who signed in
  through it. **Remove** asks first and says how many sessions end; those Viewers are signed
  out at once. A loopback installation says **Network only**.
- **Push token:** whether one is set and when it was created. **Manage push token** creates
  or replaces it.
- **Sessions:** each browser signed in, with its browser and system, address, and when it
  signed in and ends. **Sign out** ends one; **Sign out everywhere** ends all of them,
  including this browser, which then shows the sign-in page. On a loopback installation it
  closes the sessions and this browser starts a new one.

The database is at schema 10. Before an upgrade, [back up](/guides/backup-restore/) the installation.
