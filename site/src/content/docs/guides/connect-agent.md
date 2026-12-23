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

Add the server by its address alone. For Claude Code:

```sh
claude mcp add --transport http beetle-design https://design.example.com/mcp
```

Then, in Claude Code, run `/mcp`, choose **beetle-design** and authenticate. Your browser opens
the installation: sign in if asked, check the request and select **Approve**.

- The app's name is what the app calls itself; Beetle Design cannot verify it. Approve only a
  sign-in you just started yourself, and check where it says it returns to.
- An app that is a website, not a program on your computer, gets a warning naming the host the
  token goes to, and only **Read** is ticked.
- Tick the permissions the work needs. **Read** is always on, and you can give no more than your
  role does: a Viewer's agent only reads; a Reviewer's can also comment and decide.
- It lasts 30 days, then the agent asks you to sign in again.
- The token is listed under **Your tokens** as "name · MCP". **Revoke** it there to disconnect
  the agent.

On a local installation there is no sign-in: you approve as the Owner.

The agent sees only the tools its token and your role can use, and everything it does is
checked, shown and recorded as that token. Uploads and imports are not tools; use
[Import a screenshot bundle](/guides/import-bundle/).

The server speaks the Streamable HTTP transport without sessions or streams.

### With a token instead

Where no browser can be used, create a
[personal access token](/guides/push-token/) with the permissions the work needs and add it as a
header:

```sh
claude mcp add --transport http beetle-design https://design.example.com/mcp \
  --header "Authorization: Bearer $BEETLE_DESIGN_TOKEN"
```

This command saves the token itself in the agent's configuration file. Use a token made for this
agent, with only the permissions the work needs and a short expiry, and revoke it when the agent
no longer needs it. A machine identity from your sign-in provider
([service accounts](/guides/oidc-operations/#let-a-machine-in-with-the-provider-service-accounts))
works the same way, without comments and decisions.

## Without MCP

Select **Download skill** under **Connect an agent** (or `GET /api/v1/agent-skill` with a token). The .zip
holds `beetle-design/SKILL.md`, in the Agent Skills format: how to connect to this installation,
every operation over the HTTP API and an example of each edit. Unzip it where your agent reads
skills, such as `~/.claude/skills/`. It contains no token. Download it again after an upgrade.

## Behind a proxy

A proxy in front of Beetle Design must let these paths through to it, without its own sign-in:

- `/mcp`, with the `Authorization` header, as for `/api/v1` requests with a token
- `/oauth/*`
- `/.well-known/oauth-*` (leave other `/.well-known/` paths, such as certificate challenges, as
  they are)

An agent cannot complete a proxy's browser sign-in. Keep the `Host` header as the browser sends
it, and set `BEETLE_DESIGN_ORIGIN` to the address people and agents use: the sign-in's addresses
come from it.
