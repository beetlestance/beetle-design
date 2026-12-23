---
title: Troubleshooting
description: What each error code means and what to do about it.
sidebar:
  order: 5
---

## Common problems

**Home says "Beetle Design is not answering".** The backend is not running or not healthy.
Run `docker compose ps`, then `docker compose logs backend`. Press **Retry** once it is up.

**Every API call answers 403 `host_not_allowed`.** You opened the installation under an
address other than `BEETLE_DESIGN_ORIGIN`. Set it in `.env` to exactly the address you
open, then run `docker compose up -d`.

**Setup or the backend stops with `network_access_required`.** `BEETLE_DESIGN_ORIGIN` or
`BEETLE_DESIGN_BIND` is not a loopback address. Either keep both on `127.0.0.1`, or set
`BEETLE_DESIGN_ACCESS=network` with an `https://` origin. See
[Open from other machines](/guides/network-access/).

**Home asks you to sign in.** Use the account configured as the installation owner.
On the first sign-in, the provider must return the configured email as verified.

**An import answers `token_required`.** Send `Authorization: Bearer <token>`.
See [access tokens](/guides/push-token/).

**Sending `review.json` answers `review_changed`.** Someone changed the review after you
read it. Read it again (it replaces your file), redo your changes, and send it again.

**Upload screenshots says the archive is refused.** The page names the entry and the reason
(see [Bundles](/concepts/bundles/#upload-a-zip)). Make a plain .zip of the bundle folder
with UTF-8 names and no links, for example `cd my-bundle && zip -r ../my-bundle.zip .`, and
upload it again.

**Upload screenshots stops with `csrf_invalid` or `session_required`.** The browser session
ended. Reload the page and upload again.

**Remove on Home says an upload for the project is open (`project_busy`).** An import or an
upload to that project has not finished. Let it finish, or wait for its checks to end, then
remove the project. An upload nobody finishes is refused after 24 hours.

**The backend logs "Warning: the sample project was refused".** The sample shipped in the image
failed a check. The backend removes its upload, starts without it, and tries again at the
next start. The line gives the reason; please report it. `BEETLE_DESIGN_SAMPLE=off` stops the
attempt.

**A link to `/projects/sample/...` says "Nothing to review".** The sample's project id is
`_sample` now, and it is listed under **Examples** on Home. The page links to the same place in
the example. A project of your own may be called `sample`; pushes to it never touch the example.

**The backend logs "Warning: the sample could not move".** Startup moves a sample installed by
an earlier release from project `sample` to `_sample` once. The move changed nothing and runs
again at the next start, and the sample is not installed meanwhile; the line gives the reason.

## Error codes

| Code                     | Status | Means and what to do                                                     |
| ------------------------ | ------ | ------------------------------------------------------------------------ |
| `bundle_refused`         | 422    | The bundle breaks a rule. The message names the file and the value found. Fix the bundle and push again. |
| `archive_refused`        | 422    | An imported .zip breaks a rule of the reader. The message names the entry. Make a plain .zip and import again. |
| `import_busy`            | 409    | Another import is being unpacked. Send yours again when it has finished. |
| `staged_import_not_found` | 404   | No checked import has that id, or the installation restarted since the check. Check the archive again. |
| `staged_import_gone`     | 410    | The check was already imported, or is over 15 minutes old. Check the archive again. |
| `token_required`         | 401    | No token and no browser session was sent.                                |
| `token_invalid`          | 401    | The token is wrong, revoked or expired. Create a new one.                |
| `token_permission`       | 403    | The token lacks the permission. Create one that has it.                  |
| `token_not_allowed`      | 403    | No token can do this; use the browser.                                   |
| `machine_not_registered` | 403    | No service account is registered for this machine. Register it.          |
| `machine_disabled`       | 403    | The service account is disabled. An Admin enables it.                    |
| `machine_client_mismatch` | 403   | The token's `azp` or `client_id` is not the account's client ID.         |
| `provider_unavailable`   | 503    | The sign-in provider's keys cannot be read. Check the provider; retry.   |
| `service_accounts_off`   | 409    | Set `BEETLE_DESIGN_OIDC_API_AUDIENCE` on a network installation.         |
| `service_account_exists` | 409    | That subject is registered already.                                      |
| `service_account_limit`  | 409    | There are 100 service accounts. Delete one first.                        |
| `token_not_found`        | 404    | No such token, or it is not yours to revoke.                             |
| `token_limit`            | 409    | You hold 50 live tokens. Revoke one first.                               |
| `too_many_attempts`      | 429    | Too many refused or too many new tokens; wait a minute.                  |
| `host_not_allowed`       | 403    | The `Host` is not the configured origin. Set `BEETLE_DESIGN_ORIGIN`.     |
| `session_required`       | 401    | No browser session. The page starts one by itself; reload it.            |
| `oidc_required`          | 401    | Sign in through the installation’s OIDC provider.                       |
| `forbidden_role`           | 403    | Your role does not reach. Ask an Admin for the role the action needs.    |
| `project_not_found`        | 404    | No such project, or you have no role on it.                              |
| `session_ended`            | 401    | This browser's session ended: signed out, expired or access removed.     |
| `owner_only`               | 403    | Only the Owner changes an Admin, and nobody changes the Owner's role.    |
| `invalid_access_rule`      | 400    | Not an email or `@domain`, a wildcard, or the owner's own (`reason`).    |
| `access_rule_exists`       | 409    | That email or domain is already allowed.                                 |
| `access_rules_full`        | 409    | The installation holds 1,000 rules. Remove one first.                    |
| `access_rules_need_network`| 409    | Invitations need a network installation.                                 |
| `already_member`           | 409    | They are a member already. Change their role in **Members**.             |
| `not_signed_in`            | 409    | Admin is given only to a person who has signed in.                       |
| `no_access_left`           | 409    | That change leaves the person no access. Remove them instead. |
| `installation_admin`       | 409    | An installation Admin already holds every project. |
| `member_not_found`         | 404    | That member was removed already. Reload Installation.                    |
| `exchange_refused`       | 403    | A session was asked for from outside the installation's own page.        |
| `csrf_invalid`           | 403    | A browser write lacked the CSRF token or the exact `Origin`. Reload.     |
| `cross_site`             | 403    | The request came from another site.                                      |
| `too_many_attempts`      | 429    | More than 10 session exchanges in a minute from one address. Wait.       |
| `upload_not_found`       | 404    | No such upload. Start a new one.                                         |
| `blob_not_in_upload`     | 404    | That SHA-256 is not in the upload's file list.                           |
| `upload_closed`          | 409    | The upload is already checking, sealed or refused. Start a new one.      |
| `upload_checking`        | 409    | Home cannot remove an upload while its images are checked. Wait.         |
| `upload_open`            | 409    | Only a refused upload can be removed. An open one expires after 24 hours. |
| `upload_incomplete`      | 409    | Some files have not arrived. The message names the first one.            |
| `offset_mismatch`        | 409    | The chunk starts after the bytes received. Send from the offset given.   |
| `chunk_conflict`         | 409    | The chunk's bytes differ from those already received at that offset.     |
| `hash_mismatch`          | 422    | The file's bytes do not match its SHA-256. It was dropped; send it again. |
| `chunk_too_large`        | 413, 422 | The chunk is over 8 MiB, or ends past the end of the file.            |
| `invalid_batch`          | 400    | A batch body is malformed: wrong lengths, more than 1,000 files, a file twice, or a size the upload does not list. The message names the file. |
| `revision_not_found`     | 404    | No such project or revision.                                             |
| `project_not_found`      | 404    | No such project. It may have been removed already; reload Home.          |
| `project_busy`           | 409    | An upload for the project is open or being checked. Remove it once that ends. |
| `review_changed`         | 409    | The review changed after you read it. Read it again, redo your changes and send it. |
| `review_refused`         | 422    | The review breaks a rule of who may change what. The message names up to five problems. |
| `precondition_required`  | 428    | A review write had no `If-Match`. Send the `ETag` you read it with.      |
| `review_too_large`       | 413    | The review would be larger than 8 MiB.                                   |
| `comments_not_exportable` | 400  | A comment export named a comment that is fixed, resolved or not in the project. Read the list again and choose from it. |
| `body_too_large`         | 413    | The request body is too large.                                           |
| `unsupported_media_type` | 415    | Wrong `Content-Type`.                                                    |
| `invalid_request`        | 400, 415 | The request does not match the API's schema. The message says where.   |
| `not_found`              | 404    | No such API operation.                                                   |
| `internal_error`         | 500    | The backend failed. Its log has the details: `docker compose logs backend`. |

