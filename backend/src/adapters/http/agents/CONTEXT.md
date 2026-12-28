# agents

What agents connect with: the MCP server at `/mcp` and the agent skill download
([designs](../../../../../docs/system/designs.md#agents-mcp-and-the-skill),
[security](../../../../../docs/system/security.md#mcp)).

- `tools.ts`: every tool as one operation of `contracts/operations.json`, its input schema and who
  is shown it (from `route-access.ts`). A new agent operation is added here only.
- `call.ts`: a tool call as one in-process request (`app.inject`) with the caller's header. No
  store is read here.
- `mcp-routes.ts` (HTTP rules), `mcp-server.ts` (the protocol, `@modelcontextprotocol/sdk`, a new
  server per request).
- A 401 names the sign-in's metadata; the sign-in itself is `../oauth/`.
- `skill.ts`, `skill-routes.ts`: `SKILL.md` and its download (`../zip.ts`); `skill-play.ts` is its part on Play and `skill-rows.ts` is its part on
  filled attributes and lists in rows.
