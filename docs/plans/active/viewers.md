# Viewers (D1.1)

Status: approved with option A, 17 December 2026; in progress. Stage 2 of
[decision 022](../../decisions/022-identity-then-teams.md); builds on D1 identity (the account
menu and the Installation page). Prototype: states `viewers-*` in the approved prototype,
options A and B ([workflow](../../engineering/workflow.md)).

## Outcome

The owner of a network installation lets more people in by exact email or by email domain.
They sign in with the installation's OpenID Connect provider as **Viewers** and open every
project, revision, case and shared link, read only. A link in an exported comment report
([decision 021](../../decisions/021-comment-export-copy-first.md)) opens for the people it
was posted to.

## Scope (first increment)

- An allow-list of entries, each an exact email or `@domain`, that the owner adds, lists and
  removes. Removing an entry ends, at once, the sessions of every Viewer it no longer admits.
- Sign-in admits the owner as in D1, then anyone whose verified email matches an entry, as a
  Viewer. Every other ending has its own card.
- Every session carries a role, `owner` or `viewer`. Access checks name roles, never "the
  owner" ([decision 022](../../decisions/022-identity-then-teams.md)).
- Viewers get a read-only interface: Home, Review, Matrix, Coverage, Findings, their account
  menu and Export comments. The API refuses every write from a Viewer, whatever the interface
  shows.
- Network access only. On a local installation anyone at the machine is the owner, so there is
  nobody to let in.

## Options and recommendation

Two choices are open; the prototype shows them together as option A and option B.

| | A: Installation row, hidden controls | B: People page, disabled controls |
| --- | --- | --- |
| Where the owner manages Viewers | A **Viewers** row on Installation, between Owner and Push token: the entries, each with Remove and an inline confirmation, then a field and **Add** | **People** in the owner's account menu, and an Installation row that links to it: Owner, Allowed as Viewers, Viewers who have signed in (each with Sign out); **Add Viewers** takes one entry per line |
| How read only shows | What a Viewer cannot do is not drawn. A quiet **Read only** note (eye icon, tooltip) ends Review's review-loop pill, sits in its own small pill on Matrix, Coverage and Findings, and beside Home's title | The controls stay, `aria-disabled`, each with a tooltip saying why ("Only the owner decides. You are a Viewer, read only.") |
| Who has signed in | Per entry: the person's name for an email, a count for a domain, browsers signed in now | A list of people with how they matched and when they last signed in |

**Recommendation: option A. Approved: option A.**

- One owner and a handful of entries are an access setting like the provider and the push
  token, and belong beside them. A people directory with per-person actions is the start of
  stage 3 (roles, per-project access, an audit), which needs its own design.
- Hidden controls keep the Viewer's screens the reference screens with fewer controls. Disabled
  ones crowd the review loop with promises a Viewer can never act on, and Matrix, Coverage and
  Findings have no write control, so under B nothing on them says the session is read only.
- Under both options `c` and `a` in Review do not fail silently: they show "Read only: the
  owner comments and decides. You can open every case and export comments."

## Interface (option A)

- **Installation, Viewers row** (`viewers-a-installation`): "N entries · read only: every
  project and shared link, no comments or decisions". An entry shows `@example.com` with
  "Every verified email at example.com, not its subdomains · 2 people have signed in · 1
  browser now · added 16 Dec 2026", or an email with the person's name or "Has not signed in
  yet". **Remove** asks in place: "Remove @example.com? 1 browser signed in through it is
  signed out now. Anyone who also matches another entry keeps access." (`viewers-a-remove`),
  then says "Removed @example.com. 1 browser was signed out."
- **Adding:** one field, "name@example.com or @example.com", and **Add** (Enter too). Refusals
  sit under the field (`viewers-a-add-error`): a wildcard, not an email or `@domain`, the
  owner's email, already allowed. The help line says `@example.com` does not include
  `eu.example.com` and that the provider must report the email as verified. With no entries
  the row says nobody else can sign in yet (`viewers-a-empty`); on a local installation it
  says Viewers need network access, with no field (`viewers-a-local`).
- **Sign-in cards** (public pages; they name no email, project or case): "Sign in to Beetle
  Design · for the owner and the Viewers they allow" (`viewers-sign-in`); "Sign in to open this
  link", which returns to the link after sign-in (`viewers-link-sign-in`); "No access to this
  installation: the account you signed in with is not the owner and is not allowed as a
  Viewer", with **Use another account** (`viewers-refused`); "Email not verified"
  (`viewers-unverified`); "Your session ended", for an expired session or removed access
  (`viewers-ended`). Before an owner exists, only the owner can sign in, as in D1.
- **Viewer's Home** (`viewers-a-home`): projects only. No **Add project**, no uploads or refused
  bundles, no **Remove**; **Read only** beside the title.
- **Review** (`viewers-a-review`): the review loop is comments, paging and **Read only**. The
  screenshot takes no pin; no **New comment**, Delete, Resolve, Reopen or decisions. Comments,
  decisions and their authors read as they do for the owner. **Export comments** stays.
- **An exported link** (`viewers-a-link`): after sign-in, Review opens at the link's revision,
  case and shot with the comments open.
- **Matrix, Coverage, Findings** (`viewers-a-matrix`): unchanged apart from the note.
- **Account menu** (`viewers-a-account`): name, email, "Viewer · signed in with
  identity.example.com", "Read only. You can open every project and shared link, and export
  comments.", **Sign out**. No Installation.
- **Export comments** (`viewers-a-export`): allowed. It writes nothing, reports only comments
  the Viewer can already read, and lets someone who reviews in pull requests post the owner's
  comments there. Its links open only for people the installation admits.

## Data and API

- **Entries:** a `viewer_entries` table: `id`, `kind` (`email` or `domain`), `value`
  (normalised as below), `created_at`, `created_by` (an identity). Unique on `kind, value`;
  at most 1,000 entries.
- **Identities:** a Viewer's identity is stored like the owner's, by issuer and subject, with
  the name and email from their latest sign-in and its time, so the owner sees who signed in.
- **Sessions:** each gets `role` and `identity_id`, set at sign-in and never changed.
- **Matching** at sign-in, after the ID token is verified: the owner's issuer and subject give
  `owner`. Otherwise the verified email must match an entry, else `not_allowed`.

| Route | Who | Answers |
| --- | --- | --- |
| `GET /api/v1/session` | any session | Adds `role` and this session's own `name` and `email` |
| `GET /api/v1/viewers` | owner | Entries, with the identities that signed in through each and their sessions now |
| `POST /api/v1/viewers` | owner, CSRF | `{ entry }`; 201 the entry; 400 `invalid_viewer_entry` with `reason` (`format`, `wildcard`, `owner`); 409 `viewer_entry_exists`, `viewer_entries_full`, `viewers_need_network` |
| `DELETE /api/v1/viewers/{id}` | owner, CSRF | Removes it and, in the same transaction, ends every Viewer session it no longer admits; `{ sessionsEnded }` |

Request and response shapes go in `contracts/`. `GET /api/v1/auth/oidc` stays public and gains
nothing from the list. The sign-in page gets reason codes only: `not_allowed`,
`email_unverified`, `session_ended`.

## Security

- **Matching:** trim, then compare case-insensitively (ASCII lower case; domains as IDNA
  A-labels). An email entry matches that exact address, with no `+tag` or dot folding. A
  domain entry matches when the part after the last `@` equals it exactly: `@example.com`
  admits `a@example.com`, not `a@eu.example.com` or `a@example.community`. No wildcards.
- **Verified email required:** `email_verified` must be `true` in the verified ID token;
  missing counts as false. A changed email at the provider is checked again at the next
  sign-in.
- **The owner** is matched by issuer and subject before the list, is never an entry, cannot be
  removed and stays owner even when a domain entry also matches. Adding the owner's email is
  refused.
- **Removal** ends the affected sessions in the request that removes the entry. A removed
  Viewer's next request answers 401 and the page shows "Your session ended". Sessions still
  last 8 hours and are never renewed.
- **Read only by role on every route.** Each route declares the roles it admits; a test lists
  every registered route and fails on one without a declaration. A Viewer gets 403
  `forbidden_role` from:
  - Projects: `DELETE /api/v1/projects/{p}`.
  - Uploads and imports: `POST /api/v1/uploads`, `PUT …/uploads/{u}/blobs/{sha256}`,
    `POST …/uploads/{u}/batch`, `POST …/uploads/{u}/seal`, `GET …/uploads/{u}`,
    `POST /api/v1/imports/{format}`, `GET /api/v1/activity`,
    `DELETE /api/v1/activity/uploads/{u}`.
  - Review: `PUT …/revisions/{r}/review.json`.
  - Push token: `GET` and `PUT /api/v1/push-token`.
  - Installation and access: D1's Installation and session-management routes, and every
    `/api/v1/viewers` route.
  - Viewers may read projects, revisions, blobs, comparisons and `review.json`, use both
    comment-export routes (the `POST` writes nothing), and read or end their own session.
- **The push token** keeps its scope and identity, `Agent (push token)`; it is never a Viewer.
- **Privacy:** a Viewer sees only their own name and email. Only the owner can list entries or
  people, so no Viewer learns another Viewer's email. Viewers write nothing, so they appear as
  no author. Logs name an identity id and role, not an email.
- **Audit** of who changed access is stage 3 and not part of this plan.

## Acceptance

- An owner adds `lena@example.org` and `@example.com`; those people sign in as Viewers with
  verified emails; `A@Example.COM` matches, `a@eu.example.com` and `a@example.community` do
  not; an unverified email and an unknown account get their cards; nothing is stored for them.
- A Viewer opens an exported link, signs in and lands on its case and shot, read only.
- Every write and owner-only route answers 403 to a Viewer session, enforced by the route-table
  test; no Viewer can see another Viewer's email through any route.
- Removing an entry ends the matching Viewer sessions in the same request; a Viewer who still
  matches another entry stays signed in.
- The owner cannot be removed or added as an entry. A local installation refuses entries.
- Axe and visual checks in both themes cover the Viewers row, the sign-in cards and the
  Viewer's Home and Review. On approval their screenshots join the design reference, and
  [security](../../system/security.md) changes with the code.

## Out of scope

- Stage 3: reviewers who comment and decide, roles beyond Viewer, per-project access, several
  owners, agents per person and an audit of who changed access.
- Subdomain wildcards, invitations (Beetle Design sends no mail), provider groups or claims,
  more than one provider.
- Option B's extras: a people directory, per-person sign-out, adding several entries at once.
- Where the account lives in Review: settled by D1.
