# Beetle Design

**Review every screen and state before you build the API.**

[![CI](https://github.com/beetlestance/beetle-design/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/beetlestance/beetle-design/actions/workflows/ci.yml?query=branch%3Amain)
[![Release](https://img.shields.io/github/v/release/beetlestance/beetle-design)](https://github.com/beetlestance/beetle-design/releases/latest)
[![MIT licence](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Linux on amd64 and arm64](https://img.shields.io/badge/linux-amd64%20%7C%20arm64-informational)

Beetle Design is a self-hosted workbench for reviewing live HTML and CSS. Work with an
agent to explore a design, pin feedback to individual elements and approve the states
you want to ship. When the app is ready, put its screenshots beside the approved design.

<p align="center">
  <a href=".github/media/beetle-design-demo.mp4">
    <img src=".github/media/beetle-design-demo.gif" width="900" alt="Beetle Design walkthrough using the Mossy sample. Inspect tokens, compare themes, pin a comment, check layouts and download a handoff.">
  </a>
</p>

[Watch the 48-second demo in 1440p](.github/media/beetle-design-demo.mp4) ·
[View a still](.github/media/beetle-design-demo-poster.jpg) ·
[Read the docs](https://www.beetlestance.com/design/docs/)

## Quick start

Use Docker Compose v2 with Linux containers on amd64 or arm64. The Chromium renderer
needs Linux user namespaces. To build from source in a fresh directory, run

```sh
git clone https://github.com/beetlestance/beetle-design.git
cd beetle-design
cp .env.example .env
docker compose up -d --build
```

Try the bundled examples on your own machine. These links use the default port and require no agent.

1. [Play the Mossy design](http://127.0.0.1:4570/projects/_design/design/flows/visit-settings). Choose **Settings**, review notifications, then choose **Inbox** to complete the flow.
2. Open **Sample: Mossy design** on [Home](http://127.0.0.1:4570). In **Matrix**, compare the phone and desktop layouts. Open a state in **Review** and pin a comment to an element.
3. Open **Sample: Mossy**, the screenshot project. In **Checks**, look for the contrast finding and see which screenshots were never scanned.

For prebuilt images, follow [Install a release](https://www.beetlestance.com/design/docs/start/install/#install-a-release).
For an existing installation, read [Back up, restore and upgrade](https://www.beetlestance.com/design/docs/guides/backup-restore/) first.

## Inside the workbench

Select a screenshot to open it at full resolution.

| Compare states in Matrix | Inspect spacing and tokens |
| --- | --- |
| [![Mossy screens arranged by viewport and theme](.github/media/matrix.png)](.github/media/matrix.png) | [![Inspecting the notes card in Task detail](.github/media/inspect.png)](.github/media/inspect.png) |
| **Pin a comment** | **Investigate a layout failure** |
| [![Comment composer attached to a design element](.github/media/comment.png)](.github/media/comment.png) | [![Checks showing the affected design and finding](.github/media/checks.png)](.github/media/checks.png) |

## From the first screen to handoff

| When you want to… | Use |
| --- | --- |
| See where a colour, type size or component appears | **Stylesheet** and **Inspect** show tokens, usage and the CSS behind an element. |
| Review layouts at different widths | [Matrix](https://www.beetlestance.com/design/docs/guides/matrix/) puts states, themes and sizes in one grid. |
| Try another approach | [Variants](https://www.beetlestance.com/design/docs/guides/directions/) keep alternatives side by side until you choose one. |
| Catch a clipped label or low contrast | [Checks and Break UI](https://www.beetlestance.com/design/docs/guides/design-checks/) flag issues and show what happens with difficult content. |
| Agree on what to build | Pin comments, resolve feedback and approve individual states. [Hand off](https://www.beetlestance.com/design/docs/guides/build-from-handoff/) a ZIP with the design, tokens, content and review notes. |
| Check the implementation | Import a [Playwright run](https://www.beetlestance.com/design/docs/guides/import-playwright/) or [screenshot bundle](https://www.beetlestance.com/design/docs/start/first-import/) and [compare it with the design](https://www.beetlestance.com/design/docs/guides/design-implementation/). |

## Run it with your team

- **Agents and automation** — [Connect an agent over MCP](https://www.beetlestance.com/design/docs/guides/connect-agent/), use the [CLI](https://www.beetlestance.com/design/docs/guides/command-line/) or integrate with the [HTTP API](docs/system/api.md).
- **Access** — The default installation listens on loopback. For team access, follow the [HTTPS and OpenID Connect guide](https://www.beetlestance.com/design/docs/guides/network-access/).
- **Operations** — The [documentation](https://www.beetlestance.com/design/docs/) ships with each installation at `/docs/`. See the [upgrade policy](docs/system/release.md#version-support), [changelog](CHANGELOG.md) and [latest release](https://github.com/beetlestance/beetle-design/releases/latest) for upgrades.

Beetle Design runs independently. [Beetle Lab](https://github.com/beetlestance/beetle-lab) is a separate load-testing product.

## How it fits together

```mermaid
flowchart LR
  Browser --> Web["Web app and Nginx"]
  CLI["CLI and MCP clients"] --> Web
  Web -->|HTTP API| API["Backend"]
  API -->|Versions and reviews| DB["SQLite or PostgreSQL"]
  API -->|Files| Blobs["Volume or S3"]
  API <-->|Unix socket| Worker["Isolated Chromium renderer"]
```

The backend manages versions, permissions and review decisions. The renderer draws
screens and compares them without network access. See the [deployment diagram](docs/system/README.md#installation),
[design file format](docs/system/design-structure.md) and [roadmap](docs/plans/roadmap.md).

## Contributions and security

Repository contributions are limited to members. Members can start with the
[development guide](CONTRIBUTING.md). Please follow the [security reporting instructions](SECURITY.md)
for sensitive reports.

## License

[MIT](LICENSE)
