# Beetle Design

**Review every screen and state of a product before anyone builds its API.**

[v0.35.2](https://github.com/beetlestance/beetle-design/releases/tag/v0.35.2) is the latest release. Read the [documentation](https://www.beetlestance.com/design/docs/).

Beetle Design is a self-hosted workbench for designing and reviewing user interfaces. Designs
are live HTML and CSS that people and AI agents work on together. Screenshots of the built app
can sit beside them in the same project.

## What you can do

- **Design live and review.** Agents write screens as HTML and CSS; you see them drawn in the
  browser, pin comments to elements, approve screens and name versions.
- **See everything at once.** Matrix shows every state, theme and size on one grid.
- **Check before you look.** Checks finds accessibility, formatting, token and layout problems.
  Break UI fills screens with worst-case content and suggests CSS fixes.
- **Compare.** Put a design beside screenshots of the built app, or one version beside another.
- **Try directions.** Ask an agent for alternatives, compare them and pick one.
- **Hand off.** Download an approved version with its tokens, markup, content and open comments.
- **Use agents.** MCP server with browser sign-in, an agent skill, a `beetle-design` command and
  an HTTP API.
- **Work as a team.** Organisations, roles (Owner, Admin, Reviewer, Viewer), OpenID Connect
  sign-in, access tokens, service accounts and an audit list.

Screenshots come in as a bundle or a Playwright run, uploaded in the browser or from CI.

## Start

It runs with Docker Compose on your own machine or server:
[install](https://www.beetlestance.com/design/docs/start/install/), then
[import your first bundle](https://www.beetlestance.com/design/docs/start/first-import/) or
[connect an agent](https://www.beetlestance.com/design/docs/guides/connect-agent/).

The same docs ship in every installation at `/docs/`; their source is in
[site/](site/src/content/docs). How it is built is in [docs/system](docs/system/README.md), what
changed in the [changelog](CHANGELOG.md), and what is planned in the
[roadmap](docs/plans/roadmap.md).

## Relation to Beetle Lab

Beetle Design is a separate, standalone product and needs no other Beetlestance service.
[Beetle Lab](https://github.com/beetlestance/beetle-lab) is a separate load-testing tool.

## License

[MIT](LICENSE).
