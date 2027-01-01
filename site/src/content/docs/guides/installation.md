---
title: Organisations, roles and installation
description: Organisations, roles, who did what, and the Installation page.
sidebar:
  order: 17
---

Beetle Design has one owner. On a network installation it is the account that first signed
in with `BEETLE_DESIGN_OIDC_OWNER_EMAIL`; on a loopback installation it is anyone at the
machine, named **Owner**.

## Who did what

Review names who made each comment, fix, resolution and decision:

- A comment shows its author's avatar and name.
- A fix says "Fixed in 1.2.0 by CI upload · Ada Owner: the note". Agents and CI appear as their
  [token's](/guides/push-token/) name and its person.
- A resolved comment adds "Resolved by Ada Owner" with the date; an approval says "Approved by
  Ada Owner".

The name is the one your identity provider sends at sign-in (its `name` claim, else given and
family name, else the user name, else the part of the email before `@`). It is updated each
time you sign in. Comments made before names were recorded show the owner. An account that no
longer owns the installation shows as **Former account**; emails are never shown on review
screens. [Comment export](/guides/review-cases/#export-comments) names each author the same way.

## Your account

Home shows your account at the top right. Select it to see your email, the provider you signed
in with, **Installation**, and **Sign out**, which ends this browser's session
and your provider's in this browser. A loopback
installation shows **Owner** and has no sign-out. Only the Owner and installation Admins have
**Installation** in the menu.

## Organisations

Every project belongs to one organisation. Home shows the projects of one organisation at a
time; the name at the top left says which, and switches when you have more than one. **New
organisation** is in that menu, for the Owner and installation Admins.

Select **Members and settings** there, as an Admin of the organisation, to open it:

- **Members:** its people. **Add person** gives someone a role on the whole organisation or on
  chosen projects. The Owner and installation Admins pick from everyone who has signed in; an
  organisation Admin types the exact email of someone who has.
- **General:** rename it. The Owner and installation Admins can also delete it once it holds no
  project; the last organisation cannot be deleted.

To move a project, open its card's menu and select **Move to another organisation**. You must be
an Admin of both. The dialog says who will gain access, have another role or lose access before
anything changes. Links to the project stay the same. If someone is Admin of that project alone,
only the Owner can move it.

## Roles

Signing in gives no access by itself. Until an Admin gives a role, a person sees **No access
yet**. A role is given on a whole organisation or on chosen projects, and the highest that
applies counts.

| Role     | May                                                                           |
| -------- | ----------------------------------------------------------------------------- |
| Owner    | Everything, and alone gives, changes or removes the installation Admin role   |
| Admin    | Upload, import, edit designs, remove and move projects, and manage its people |
| Reviewer | Comment, resolve fixed comments and their own, reopen and decide             |
| Viewer   | Open the projects, shared links and cases, and export comments                |

An installation Admin is an Admin of every organisation and also sees **Installation**. An
organisation Admin does these things in that organisation only; only the Owner can take the
Admin role from someone who holds it. A project you have no role on does not show for you.
An Admin of one project alone has no screen for its members; the
[API](/reference/api/#organisations) serves it.

## The Installation page

**Installation** (`/installation`), for the Owner and installation Admins, has five tabs. **General** shows:

- **Access:** network or local, and the installation's address.
- **Sign-in provider:** the provider's host, issuer and client ID (never the secret).
- **Owner:** the name and email from the last sign-in. Ownership is tied to the provider
  account, so changing the email setting later does not move it.
- **Old screenshots:** which screenshots are kept, and how much they use. See
  [Old screenshots](#old-screenshots).
- **Connect an agent:** the address for agents.
- **Sessions:** when this browser signed in, and below it the other browsers this account is
  signed in on, each with its own **Sign out**.
  **Sign out everywhere** ends all of them,
  including this browser, which then shows the sign-in page. On a loopback installation it
  closes the sessions and this browser starts a new one.

### Old screenshots

Choose **The newest 20 versions of each project** or **Keep all**. A new installation starts on
the newest 20; an installation upgraded from an earlier release starts on **Keep all**.

With the newest 20, older versions of screenshots lose their pictures: kept are the newest 20
"and always any version that an unresolved comment or an approval refers to" (a comment that is
open, or fixed and not yet resolved; an approval not taken back). The version, its date,
summary, comments and decisions stay; opening it says when its pictures were cleared, and it takes
no new comment or approval. Designs are not affected. Turning this on first says how many versions lose their
pictures now and how much space that frees. **Cleared pictures cannot be brought back** except
from a [backup](/guides/backup-restore/) taken before.

**Members** lists everyone who has signed in, those with no access yet first. **Give access**
chooses the organisation, the role and the projects. A person's menu makes them an installation
Admin (the Owner only) or blocks them, which signs them out and refuses them until you unblock
them. Removing someone from one organisation is done on that organisation's page. A loopback
installation says **Network only**.

**Service accounts** lists the machines that sign in with the provider's client credentials
and those seen but not registered, and which organisations each covers; see
[service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts).
It needs network access.

**Tokens** lists your [access tokens](/guides/push-token/) and, under **Everyone's**, everyone's,
with **Revoke**.

**Audit** lists sign-ins, refused sign-ins (without the email), access, organisation and project
move changes, and token and service account events, newest first. They are kept for 180 days (`BEETLE_DESIGN_AUDIT_DAYS`).

Before an upgrade, [back up](/guides/backup-restore/) the installation.
