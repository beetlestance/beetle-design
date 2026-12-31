---
title: Connect an agent
description: Let an agent such as Claude Code read, edit and review designs over MCP, or with the agent skill.
sidebar:
  order: 10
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

For Codex:

```sh
codex mcp add beetle-design --url https://design.example.com/mcp
codex mcp login beetle-design
```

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
checked, shown and recorded as that token. With **Edit designs** it can also create a design, in a
new project or beside a project's screenshots. With **Read** it can build one: `read_handoff` gives it an approved
version ([build from a handoff](/guides/build-from-handoff/)). Uploads and imports are not tools; use
[Import a screenshot bundle](/guides/import-bundle/).

The server speaks the Streamable HTTP transport without sessions or streams.

### With a token instead

An agent that can run programs may also use the [command](/guides/command-line/), which sends
screenshots and design files from disk instead of through the conversation.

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

## How an agent builds a design

The skill and the MCP server tell your agent to work this way:

- **Tokens, then components, then screens.** Colours, type, spacing, radii and motion speeds are tokens, never plain
  values.
- **A component is a reusable part**, such as a button, bar, menu or field: never a whole screen, a frame or a panel
  used once. Near copies are kinds of one component.
- **Small components share a sheet.** Those that name the same `<template data-sheet="Controls">` are one row in Review
  and are approved together.
- **Icons are one component**, `components/icon.html`, with each icon a kind. Icons, and pictures marked
  `data-piece="artwork"`, have their own Stylesheet pages.
- **The logo is one component**, `<template data-piece="brand">`, with a kind for each version. The Stylesheet's first
  page, Brand, lays them out as a brand guide does.
- **Each page of your product is one screen.** Its tabs, dialogs, menus, empty and error looks are states of it, at
  most 200.
- **It edits the design on your installation**, in small steps, so you can watch and comment while it works, and names
  a version when it is ready for you to review.
- **It checks only the screens a change touches**, and marks a comment fixed with the version that fixes it. You
  resolve or reopen it.

When a component or a token changes, approve it on its own page in Review: the states that changed only by it keep
their approval.

## How a design is built

A design has four kinds of part, each made of the one before:

- **Components** (`components/`): common controls under common names, such as `button`, `text-field`, `switch`, `tabs`,
  `chips`, `dialog`. What differs from use to use is a `variant` (`solid`, `outline`, `soft`, `ghost`), a `tone`
  (`danger`, `warning`, `success`, `info`) or a `size` (`xs` to `xl`). Hover, focus, selected and disabled are states
  the styles answer, not kinds of their own.
- **Patterns** (`patterns/`): your product's own pieces that several screens use, made from components.
- **Layouts** (`layouts/`): page frames.
- **Screens** (`screens/<id>/`): one folder for each page of your product.

`tokens.json` has three layers, each pointing at the one before: values (`space.4`), roles that say what a value is for
(`"radius.control": "{radius.pill}"`) and a component's own (`"button.corner": "{radius.control}"`). Styles use the
roles, so a new look is a change to `tokens.json` alone.

## Parts used more than once

A design keeps each part in one file, such as `components/menu.html`, and a screen says where it goes and what it reads:

```html
<ui-menu data="menus.screens"></ui-menu>
```

The part's keys are then read from `menus.screens` in the content, so the same part shows other words elsewhere. It may
carry its own `<style>`, which styles that part and nothing else, and `<slot name="body">` places for markup that
differs, such as a dialog's body, filled by an element that says `slot="body"`. Ask an agent to build screens this way;
a change to a part is then one small edit, and every screen that uses it follows.

What differs from one use to the next can be an attribute too: `data-attr-aria-label="close"` reads the content, and
`data-attr-aria-label="prop:label"` reads `<ui-icon-button label="…">`. One icon button then serves every label. In a
list's rows each row can carry its own tip, press or variant this way (`data-attr-data-tip`, `data-attr-data-press`, or
`data-attr-label="editLabel"` on the use), and a row can hold one list of its own with `data-each`.

A comment on a part stays with the one use it was made on: two menus on a screen are told apart, as `m1/title` and
`m2/title`.

## Motions

A design writes each movement once, as `@keyframes` with a name in `styles/motion.css`, and uses it by that name:

```css
/* styles/motion.css */
@keyframes menu-in { from { opacity: 0; } }

/* in components/menu.html's <style> */
.menu[data-open] { animation: menu-in var(--motion-fast) var(--motion-ease); }
```

Speeds and easings are tokens in `tokens.json`; one written as a plain value is reported as Token drift. Live pages
play motions, except for a reader who asks for reduced motion. Thumbnails, comparisons, checks and Break UI show where
a motion ends, so let it end where the part rests. The outline names the motions; the handoff also lists where each is used.

## A prototype to click through

A control says only what the person did: `press="add-project"` on a component, `data-press="add-project"` on a plain
element. Where that leads is written apart, in `interactions.json` for the whole design and one for each screen:

```json
{ "on": { "open-task": { "target": "task-detail.default", "move": "slide-in" } } }
```

A `target` is a screen and state, a state of the same screen, or `back`, and `move` is one of the design's motions.
**Play** (`r`) follows them. Ask your agent to link the screens. Inspect shows a control's press name and where it leads.

A flow is one journey, the presses it takes and where it ends. It lives in `flows.json`:

```json
{
  "flows": [
    {
      "id": "finish-a-task",
      "name": "Finish a task",
      "start": "inbox",
      "goal": "mark the task done",
      "steps": ["open-task", "mark-done"],
      "ends": "task-detail.done"
    }
  ]
}
```

A flow's address is your installation's address followed by `/projects/PROJECT/design/flows/ID`, such as
`/projects/mossy/design/flows/finish-a-task`; it plays the newest named version. With `?version=draft` it plays what was
last saved, which is how `beetle-design design outline --project PROJECT` prints each. It opens Play on a computer. On a
phone it shows only the prototype. Whoever opens it signs in and must be able to see the project; there are no public
links.

Playing a flow with steps, the line above the page ends in the goal, the bar over Play says how far along you are, such
as "2 of 3", and **Hint** (`n`) rings the control that leads on. A press that leads nowhere briefly rings everything
that can be pressed. Nothing is blocked: you can leave the path, and the count stays at the last step reached. At the
last step it says **Done**.

Where people see different things, `flows.json` may also name up to 10 actors. An interaction gives the usual place, and
`instead` says what this person gets there:

```json
{
  "flows": [],
  "actors": [
    { "id": "owner", "name": "Owner", "start": "inbox" },
    {
      "id": "viewer",
      "name": "Viewer",
      "start": "inbox",
      "instead": { "task-detail.default": "task-detail.read-only" }
    }
  ]
}
```

With two or more, **Play** has **View as** beside the flows. Choosing someone starts again at their `start`. `sees`
lists what else is drawn for them as it is; a place that is neither that, their start nor something they are taken to
says "Not drawn for Viewer" above the page. The first actor is chosen to begin with, and `as=viewer` in the address
chooses another, also in a flow's address. Changing `flows.json` asks for no approval again.

**Checks** lists what cannot be walked: a press nothing answers, an interaction no control uses, and a flow that stops
or ends elsewhere.

## Content that can be broken

[Break UI](/guides/design-checks/#break-ui) fills a design's screens with worst-case content made from its schema. Ask
an agent that makes or edits a design to describe the content as your product has it:

- `x-kind` in `content.schema.json` where a field's name does not say what it is: `person-name`, `email`, `link`,
  `file-name`, `id`, `job-title`, `label`, `message`, `count`, `money`, `percentage`, `date` or `status`.
- `maxLength`, `maxItems` and the other limits your product really has.
- `required` for what is always there.
- `"rtl": true` in `design.json` when the design supports right-to-left languages.

A break you answer with **Bug** reaches the agent as an ordinary comment, with the value, the cause and the fix. The
downloaded skill says all of this to the agent.

## Ask for variants

Say, for example, "Show me three variants of Home". The agent starts each one as a named
alternative to the design, with a sentence saying what is different, and edits it; the design stays
as it is. At most four are open at a time. You [compare them, comment and choose](/guides/directions/)
in Review, under **Compare**; an agent cannot choose. Agents and the command line call a variant a
direction.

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

An agent cannot complete a proxy's browser sign-in. Keep the `Host` header as it was sent, and
set `BEETLE_DESIGN_ORIGIN` to the address people use: the sign-in's addresses come from the
configuration.

### When the proxy cannot let agents through

If the same installation is also reachable at a second name without the sign-in proxy, such as a
private network name, set that address too:

```sh
BEETLE_DESIGN_ORIGIN=https://design.example.com
BEETLE_DESIGN_MCP_ORIGIN=https://design.private.example.com
```

Agents then use `https://design.private.example.com/mcp`: **Connect an agent** and the skill show
it. Everything a program calls is on that address. Only the approval happens in your browser, on
`https://design.example.com`, so the computer running the browser must reach that one and the
agent must reach the other.

- Point the second name at the web service, and keep its `Host` header. A proxy that rewrites
  `Host` leaves Beetle Design unable to tell which address was used.
- The sign-in proxy does not protect the second address; Beetle Design's own checks do. Keep it
  on a network only your agents' machines can reach.
- Use `https` where you can. Over `http`, tokens travel in clear, and some agents refuse it.
- An agent already added with the old address keeps its token until it expires; add the new
  address before it signs in again.
