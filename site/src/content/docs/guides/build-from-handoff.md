---
title: Build from a handoff
description: See, build and send back a design version that was handed off to you, with or without access to Beetle Design.
sidebar:
  order: 7
---

A handoff is one version of a design as a .zip, for the person or agent who builds it. Someone downloads it with
[**Hand off**](/guides/design-implementation/#hand-a-version-to-whoever-builds-it) and sends it to you. You need no access to
Beetle Design to use it.

It is a specification. Build it in your own stack; its HTML is there to read, not to ship.

## See it

Unzip it and open `preview.html` in a browser. It shows every screen live, in each state, skin, viewport and content.
Press what opens a menu to open it. The page works offline and sends nothing.

- A screen marked **Not approved** may still change. The line above it says why. Ask before you build it.
- **This state does not load** means the design itself is broken there. Ask for a new version.
- **Extreme** and **Empty** content show how the layout holds up with long text and with none.

## Build it

Start with `README.md`. It lists the screens with their approval, explains the attributes in the markup, and says what
is already known: content that cannot happen, bugs still open, and comments not yet resolved.

Under **Notes for the builder** it says what your own code has to handle for this content, because no style in the
design can: initials, "1 member" and "2 members", number, money and date formats, and values that may be missing. Each
note names its fields. `handoff.json` has the same under `notes`.

Under **Motions** it lists each movement the design names, the rules that use it and their speeds. The pictures and the
page alone show where a motion ends. `handoff.json` has the same under `motions`.

| Use | For |
| --- | --- |
| `tokens.css` | Colours, spacing and type as custom properties, one block for each skin |
| `tokens/<skin>.tokens.json` | The same in the [Design Tokens format](https://www.designtokens.org/tr/2025.10/format/), one file a skin, for tools that read it |
| `design/content.schema.json` | Every text and list, with its type and longest length: a start for your API |
| `design/fixtures/` | Content to build and test with |
| `design/components/` | Each shared part: its markup and, when it has one, its own style |
| `design/styles/motion.css` | The motions, when the design names any |
| `handoff.json` | The screens, states, ids, notes and motions as data |

## Compare what you built

**Page alone** in the preview opens the design without the controls. Its address says what it shows:

```
preview.html#screen=inbox&state=menu-open&skin=dark&vp=phone&profile=ideal&bare=1
```

Open it at the viewport's size beside your own page, in the same browser: two browsers never draw text
quite the same. A script that takes screenshots should wait until `data-ready` on `<html>` equals the address after `#`. If
the page could not be drawn, `data-problem` says why.

## Send it back

Name your screenshots by the ids in the README (case `inbox.menu-open`, skin `dark`, viewport `phone`) in the
`manifest.json` of a [bundle](/guides/import-bundle/), then upload it with the README's command. It needs a
[token](/guides/push-token/) that may upload to the project. The command names the version you built, so reviewers
[compare](/guides/design-implementation/#compare-with-design) your screenshots with that one, also after a newer version is approved.

Without a token, send the bundle to someone who has access.

## With an agent

Give the agent the unzipped folder and ask it to start with `README.md`. An agent [connected](/guides/connect-agent/) to the
installation can read the same files with the tool `read_handoff`, and the agent skill says how to build from them.
