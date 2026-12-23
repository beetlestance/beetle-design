---
title: Manage the installation
description: See who made each comment and decision, and manage the installation, its access tokens and the browsers signed in.
sidebar:
  order: 9
---

Beetle Design has one owner. On a network installation it is the account that first signed
in with `BEETLE_DESIGN_OIDC_OWNER_EMAIL`; on a loopback installation it is anyone at the
machine, named **Owner**.

## Who did what

Review names who made each comment, fix, resolution and decision:

- A comment shows its author's avatar and name.
- A fix says "Fixed in 1.2.0 by CI upload · Ada Owner: the note". Agents and CI appear as their
  [token's](/guides/push-token/) name and its person.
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
installation shows **Owner** and has no sign-out. The menu names your role; only the Owner
and Admins have **Installation**.

## Roles

On a network installation everyone besides the owner has a role, on every project or on chosen
ones. The highest that applies counts.

| Role     | May                                                                            |
| -------- | ------------------------------------------------------------------------------ |
| Owner    | Everything, and alone gives, changes or removes the Admin role                 |
| Admin    | Upload, import, edit designs, remove projects, manage Reviewers and Viewers    |
| Reviewer | Comment, resolve, reopen and decide                                            |
| Viewer   | Open the projects, shared links and cases, and export comments                 |

An Admin of the installation also sees **Installation**; an Admin of one project does these
things there only. A project you have no role on does not show for you.

## The Installation page

**Installation** (`/installation`), for the Owner and Admins, has five tabs. **General** shows:

- **Access:** network or local, and the installation's address.
- **Sign-in provider:** the provider's host, issuer and client ID (never the secret).
- **Owner:** the name and email from the last sign-in. Ownership is tied to the provider
  account, so changing the email setting later does not move it.
- **Sessions:** each browser signed in, with its browser and system, address, and when it
  signed in and ends. **Sign out** ends one; **Sign out everywhere** ends all of them,
  including this browser, which then shows the sign-in page. On a loopback installation it
  closes the sessions and this browser starts a new one.

**Members** lists people and invited emails with their role, projects and when they were last
seen. **Invite by email** takes an email or `@domain` (that domain only, not
`team.example.com`), a role and the projects; no mail is sent, so send them the sign-in address
it copies. **Remove** asks first and signs the person out at once; someone a domain still admits
stays blocked until **Allow again**. A loopback installation says **Network only**.

**Service accounts** lists the machines that sign in with the provider's client credentials
and those seen but not registered; see
[service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts).
It needs network access.

**Tokens** lists your [access tokens](/guides/push-token/) and, under **Everyone's**, everyone's,
with **Revoke**.

**Audit** lists sign-ins, refused sign-ins (without the email), access changes, and token and service account events,
newest first. They are kept for 180 days (`BEETLE_DESIGN_AUDIT_DAYS`).

The database is at schema 15 (PostgreSQL: 6). Before an upgrade, [back up](/guides/backup-restore/) the installation.
