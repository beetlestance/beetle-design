# Access: many people and many agents

Status: active (approved 23 Dec 2026), phase Access ([roadmap](../roadmap.md)); answers below. D2 step 3
shipped first on the push token; Access starts after D2 step 4. Interface reference: the approved
prototype's shots, `access-*` in the [design reference](../../design/README.md) (decision 023).
Builds on decisions 015, 019, 022 and 024.

## Outcome

Several people review with their own names and roles, per project. Every script and agent
has its own credential with limited powers, so activity and locks say who did what. An
Owner or Admin can see who signed in, which tokens were used and what access changed.

## Roles

| Role | Held | May |
| --- | --- | --- |
| Owner | Installation, exactly one (claimed as today) | Everything |
| Admin | Installation or a project | Upload, import and edit designs there; manage its Reviewers and Viewers; installation Admin also settings, service accounts, any token, audit |
| Reviewer | Every project or a project | Judge: comment, resolve, reopen, decide |
| Viewer | Every project or a project | Read and export comments |

A person's role on a project is the highest of their installation, every-project and project
roles. Only the Owner gives, changes or removes the Admin role; an Admin manages Reviewers
and Viewers and never the Owner or another Admin. A project the caller has no role on
answers 404, never 403, and is missing from every list.

| Route family | Viewer | Reviewer | Project Admin | Admin, Owner |
| --- | --- | --- | --- | --- |
| Read projects, revisions, designs, blobs, review, export | Yes | Yes | Yes | All projects |
| Comment, resolve, reopen, decide | No | Yes | Yes | Yes |
| Upload and import into a project, edit a design | No | No | Yes | Yes |
| Create a project (first upload) | No | No | No | Yes |
| Remove a project, manage its Reviewers and Viewers | No | No | Yes | Yes |
| Give or take the Admin role | No | No | No | Owner only |
| Own tokens and sessions | Yes | Yes | Yes | Yes |
| Installation, members, rules, service accounts, all tokens, audit | No | No | No | Yes |

`route-access.ts` changes from role lists to one declaration per route: permission, scope
(installation or the route's project) and the credential kinds admitted. An undeclared route
still fails startup. Roles are read from the database on every request. Two routes need care:
`/blobs/{sha256}` must find a project the caller sees that names the blob, and `/activity`
is filtered by project.

## Sign-in and the Viewers allow-list

- The allow-list becomes **access rules**: an exact email or `@domain`, plus a role (Reviewer
  or Viewer) on every project or on chosen ones. Today's entries become Viewer on every
  project, so nothing changes for anyone.
- **Invite** allows an exact email with a role. No mail is sent (decision 021); the Admin
  copies the sign-in link. Admin can only be given to a person who has signed in.
- A person's own role, once set, replaces what a domain rule gives them.
- **Remove** ends sessions and revokes tokens at once. Someone a domain rule still admits is
  marked blocked until an Admin allows them again.
- Local access stays one implicit Owner: members and service accounts need network access,
  tokens work in both.

## Personal access tokens

- `bd_` and 43 URL-safe random characters; only the SHA-256 is stored; shown once.
- One kind of token: a name, an expiry (90 days by default, 365 at most), every project (no
  per-project limit for now) and permissions: **read** (always on), **comment and decide**,
  **upload**, **edit designs**. The push token, scripts and MCP clients all hold the same kind.
- Power is the permissions AND the owner's current role on the project, so it falls with the
  role and ends with the person. A token never reaches members, tokens, settings or removal.
- A personal token acts as its person: with **comment and decide** an agent may comment,
  resolve, reopen and decide, shown as the token's name and its person, within that
  person's role (a Reviewer's token cannot upload or edit).
- Last used (to the minute) and revocation are listed; Admins can revoke any token but the
  Owner's (Owner only) and never see one. At most 50 per person; 60 failed bearer attempts a minute per address.
- `Authorization` selects the token path and cookies are then ignored (as today).

## Service accounts

Machine identities belong to the provider; Beetle Design stores no secret for them.

- On only when `BEETLE_DESIGN_OIDC_API_AUDIENCE` is set and differs from the web client id.
- A client-credentials JWT is verified against the issuer's keys (cached, refetched once on
  an unknown key; the backchannel origin applies): asymmetric signature, `iss`, audience,
  `exp` and `nbf` with 30 s skew, access tokens only (a `typ`, when sent, of `JWT` or `at+jwt`; no
  `nonce` or `at_hash`).
- An Admin registers it by issuer and `sub`, with a name and permissions: **read**,
  **upload**, **edit designs**. A service account never comments or decides. It holds no role: its
  permissions alone grant those powers, on every project (as tokens, for now), and the route
  table above is for people. A client id, when given, must also match `azp` or `client_id`.
- A verified but unregistered machine gets 403 and is listed as "seen", ready to register.
  A person's provider token is not accepted as a bearer in this phase.

## The push token

Not a kind of its own. The migration turns it into an ordinary token named "Push token",
owned by the Owner, with the same hash and today's powers as permissions (read, upload,
comment and decide, edit designs), expiring 365 days after the migration like any token at the maximum.
Scripts keep working until then; it is listed, renewed and revoked like the others.
`GET`/`PUT /api/v1/push-token` are removed in that release.

## Audit

| Kind | Recorded |
| --- | --- |
| Sign-ins | Success, refusal with reason (the refused email is never shown to Admins; only a hash to count repeats), sign-out, session ended by an Admin |
| Tokens | Created, revoked, expired, first use of a day from an address, refused use |
| Access | Members, rules, roles, service accounts, consent given or withdrawn, project removed |

A row holds time, actor, action, target, project, address and outcome; never a secret.
Append only, kept 180 days (`BEETLE_DESIGN_AUDIT_DAYS`, 30 to 730), with repeated refusals
counted in one row. Owner and Admin read it; each person sees their own sign-ins and token
use. An access change and its row commit in one transaction.

## Actor naming

| Credential | Stored actor | Shown |
| --- | --- | --- |
| Session | `user:<16 hex>` or `local` (unchanged) | Maya R. |
| Token (personal, MCP or the migrated push token) | `token:<id>` | CI upload · Maya R. |
| Service account | `service:<id>` | Release bot (service account) |
| Old push token | `token:push` (history only) | Agent (push token) |

Comments, decisions, resolutions, versions and activity use the same `people` map; names of
removed people and revoked tokens are kept, emails never leave member screens. A design lock
belongs to one credential, so two agents of one person never share it.

## Data

SQLite and PostgreSQL get the same migration step; the SQLite to PostgreSQL import copies it.

| Table | Holds |
| --- | --- |
| `users` | actor id, issuer, subject, name, email, installation role (owner, admin), blocked, times; takes over `oidc_owner` and `identities` |
| `access_rules` | email or domain, role; replaces `viewer_entries` |
| `grants` | holder (user, rule or service account), project or every project, role |
| `tokens` | owner (person or, for none, the Owner), name, how it was made (created, MCP sign-in, migrated), hash, permissions, expires, last used, revoked; replaces `push_tokens` |
| `service_accounts`, `seen_machines` | issuer, subject, client id, name, permissions, disabled, last used |
| `audit_events` | the rows above, indexed by time, actor and kind |

Sessions gain the user id and stop storing a role.

## API

| Route | Does |
| --- | --- |
| `GET /api/v1/members`, `PATCH`, `DELETE …/{id}` | People, installation and every-project roles, block |
| `GET`, `POST`, `DELETE /api/v1/access-rules` | Invites and domains; replaces `/viewers` |
| `GET /api/v1/projects/{p}/members`, `PUT`, `DELETE …/{id}` | Project roles |
| `GET`, `POST /api/v1/tokens`, `DELETE …/{id}` | Own tokens; `?all=1` for Admins |
| `GET`, `POST /api/v1/service-accounts`, `PATCH`, `DELETE …/{id}`, `GET …/seen` | Machines |
| `GET /api/v1/audit` | Filtered by actor, kind, project and time, paged |

Existing routes accept any token or service account whose permissions cover them.

## Delivery, each step a release

1. Prototype approved (23 Dec 2026).
2. Members, roles, access rules, project access, per-route permissions, Review by role;
   audit of sign-ins and access changes.
3. Personal access tokens, the push token migration, token audit; docs and `curl` examples.
4. Service accounts.

Then Agents: `/mcp` and OAuth 2.1 (PKCE, dynamic client registration). Its consent screen is
in the prototype: it issues an ordinary token with the permissions approved, within the
person's role, listed and revoked with the other tokens.

## Answers (23 Dec 2026)

1. Reviewers only judge; uploads, imports and design edits are Admin and Owner work.
2. Service accounts never comment or decide; a personal token's agent may, as its person.
3. Tokens reach every project for now.
4. No special token: the push token becomes an ordinary token with permissions.
5. Admins never see the email of a refused sign-in.
6. Only the Owner manages Admins.
