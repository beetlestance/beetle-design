# Agents: MCP server, MCP sign-in and the agent skill

Status: proposed (23 Dec 2026), phase Agents ([roadmap](../roadmap.md)). The consent screen was
approved with Access (`docs/design/reference/access-consent-*.png`); everything else here needs
approval before work starts.

## Outcome

An agent such as Claude Code connects to an installation with one URL, `https://<host>/mcp`.
The person signs in in their browser, approves what the agent may do, and the agent reads
projects and designs, edits designs, comments and decides through MCP tools, within that person's
role. Agents without MCP download a skill that describes the same operations over the HTTP API.
Nothing reaches data except through the public API.

## MCP server

- Streamable HTTP transport at `/mcp` (current MCP specification), stateless: no server-side MCP
  session is kept; every request carries `Authorization: Bearer` (a personal access token or a
  service account) and is checked as any API request is.
- Each tool is one call of the public API, made in-process through the same router, route
  permission table and validation (`app.inject`), never a second path to the stores. A tool's
  input schema is the operation's request schema from `contracts/`; its result is the response
  body, or the API's problem (code, message, `problems[]`) as a tool error.
- Tools, by the permission they need:

  | Permission | Tools |
  | --- | --- |
  | read | `list_projects`, `read_design`, `read_outline`, `read_element`, `search_design`, `read_changes`, `read_review`, `read_comments_report` |
  | edit designs | `edit_design` (operations, batches), `name_version`, `lock_screen`, `unlock_screen` |
  | comment and decide | `add_comment`, `mark_fixed`, `resolve_comment`, `reopen_comment`, `decide`, `clear_decision` |

  `tools/list` shows only the tools the caller's token and role can use. Uploads and imports stay
  HTTP only (binary bundles).
- Bounded: request body 1 MiB (as `edit_design` today), one JSON-RPC message per request (no
  batches), tool results capped at the API's own limits.

## MCP sign-in (OAuth 2.1)

Beetle Design is both the protected resource and its own authorization server for MCP clients;
the OpenID Connect provider still signs the person in.

- Discovery: `/.well-known/oauth-protected-resource` (RFC 9728) names the resource `…/mcp` and
  the authorization server; `/.well-known/oauth-authorization-server` (RFC 8414). A 401 from
  `/mcp` carries `WWW-Authenticate` with the metadata URL.
- Dynamic client registration (RFC 7591) at `POST /oauth/register`: public clients only (no
  secret), name, redirect URIs that are `https` or loopback `http`. Open to anyone who can reach
  the server, because registering grants nothing; bounded (1,000 clients, unused ones removed
  after 30 days), rate-limited per address.
- `GET /oauth/authorize`: authorization code with PKCE `S256` only, exact redirect URI match,
  `resource` (RFC 8707) must be this installation's `/mcp`, `state` passed back. Without a
  session the person signs in first and returns. The consent screen (approved) shows the client's
  self-declared name as unverified, where it returns to, the permissions (limited to the
  person's role) and the lifetime.
- Approve issues an ordinary personal access token (`how` = MCP sign-in) with the permissions
  approved, every project, 30 days; `POST /oauth/token` exchanges the one-time code (60 s) for
  it. No refresh tokens: when it expires the agent signs in again. It is listed in the person's
  Tokens as "client name · MCP" and revoked like any token; removing the person revokes it.
- Local access (no sign-in): the implicit Owner approves; the same screens apply.
- Audit: client registered, consent given, consent refused (counted), token issued.

## Agent skill

`GET /api/v1/agent-skill` returns a ZIP with `SKILL.md`: what Beetle Design is, how to connect
(MCP URL, or a token and `curl`), the editing operations with one example each, generated from
`contracts/operations.json` and the schemas at build time with this installation's origin filled
in. Needs a session or a read token. Installation, General gains "Connect an agent": the MCP URL
to copy and the skill download.

## A proxy in front

An installation behind a sign-in proxy must let `/mcp`, `/oauth/*` and `/.well-known/oauth-*`
through to Beetle Design, as it does for `/api/v1` with tokens today. The operations guide says
so.

## Delivery, each step a release

1. MCP server on personal access tokens and service accounts; the agent skill and "Connect an
   agent". Agents can already connect with a token in a header.
2. MCP sign-in: discovery, registration, authorize with consent, token exchange, audit.

## Questions

1. Uploads through MCP: left out (bundles are binary and large). Agree?
2. No refresh tokens: an MCP sign-in lasts 30 days, then the person approves again. Agree?
3. Open dynamic client registration (bounded, grants nothing until a person approves). Agree?
