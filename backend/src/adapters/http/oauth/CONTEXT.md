# oauth

MCP sign-in: Beetle Design as the authorization server of its own `/mcp`
([security](../../../../../docs/system/security.md#mcp-sign-in-oauth-21)).

- `routes.ts`: discovery and the public endpoints; `register.ts`, `authorize.ts`, `token.ts`.
  Refusals are in the OAuth shape (`answers.ts`).
- `consent-routes.ts`: the consent screen's calls, behind the session guard.
- Rules live below: `domain/oauth.ts`, `application/oauth-{clients,consent,exchange}.ts`. An
  approval and an exchange are one transaction each (`AccessStore.authorization`).
