---
title: Connect an agent
description: Let an agent such as Claude Code read, edit and review designs over MCP, or with the agent skill.
sidebar:
  order: 4
---

An agent connects to an installation at one address, `https://design.example.com/mcp` (your
installation's address followed by `/mcp`), and does what the API lets its token do.
**Connect an agent** shows the address to copy and the skill download: under **Your tokens** in the
account menu, and for the Owner and Admins also on **Installation**, **General**.

## With MCP

1. Create a [personal access token](/guides/push-token/) with the permissions the work needs:
   **Read** alone, **Edit designs** to change designs, **Comment and decide** to review.
2. Add the server to your agent. For Claude Code:

   ```sh
   claude mcp add --transport http beetle-design https://design.example.com/mcp \
     --header "Authorization: Bearer $BEETLE_DESIGN_TOKEN"
   ```

   This command saves the token itself in the agent's configuration file. Use a token made for
   this agent, with only the permissions the work needs and a short expiry, and revoke it when the
   agent no longer needs it.

The agent sees only the tools its token and your role can use, and everything it does is
checked, shown and recorded as that token. Uploads and imports are not tools; use
[Import a screenshot bundle](/guides/import-bundle/). A machine identity from your sign-in
provider ([service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts))
works the same way, without comments and decisions.

The server speaks the Streamable HTTP transport without sessions or streams. There is no sign-in
in the browser for agents yet: they need the token in the header.

## Without MCP

Select **Download skill** under **Connect an agent** (or `GET /api/v1/agent-skill` with a token). The .zip
holds `beetle-design/SKILL.md`, in the Agent Skills format: how to connect to this installation,
every operation over the HTTP API and an example of each edit. Unzip it where your agent reads
skills, such as `~/.claude/skills/`. It contains no token. Download it again after an upgrade.

## Behind a sign-in proxy

If a proxy in front of Beetle Design signs people in, it must let `/mcp` through to Beetle
Design with the `Authorization` header, as it does for `/api/v1` requests with a token. An agent
cannot complete a proxy's browser sign-in. Keep the `Host` header as the browser sends it.
