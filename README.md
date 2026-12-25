# Beetle Design

**Review every screen and state of a product before anyone builds its API.**

[v0.35.0](https://github.com/beetlestance/beetle-design/releases/tag/v0.35.0) holds a live design and screenshots of its
implementation in one project and compares them, checks live designs in the browser, breaks them with worst-case content and says why and how to fix it, hands off an approved version to whoever builds it, says who made
every comment and decision, keeps projects in organisations, lets anyone your sign-in provider allows join with no access until
you give them a role (Admin, Reviewer, Viewer) on an organisation or on chosen projects, gives people and agents personal access tokens and machines service accounts, serves an MCP server with browser sign-in, an agent skill and a command for the terminal, keeps an
audit of sign-ins, tokens and access changes,
exports open review comments as one Markdown report for a pull request or issue, and compares
revisions: Before and After, Swipe, Diff and changed regions in Review, Changed since in
Matrix. Install with Docker Compose, import screenshot
bundles over HTTP (one `curl` with a .zip) or a ZIP upload in the browser, and review them in Review, Matrix and
Checks. Agents follow up through `review.json`. Designs live in Beetle Design as plain HTML
and CSS, drawn live in the browser, and agents edit them through small API operations;
reviewers pin comments to elements, approve named versions and compare versions. See the [system docs](docs/system/README.md)
and [plans](docs/plans/README.md).

Beetle Design is a self-hosted workbench for reviewing user interfaces. AI agents can
produce screens faster than people can review them, so the hard part is no longer
drawing a screen. It is seeing every state at once, catching what breaks, and deciding
what to approve. Beetle Design is built for that part.

## What it will do

| | |
| --- | --- |
| **See everything at once** | Every screen × state × skin × viewport on one grid, instead of clicking through flows to find hidden states. |
| **Checks before eyes** | Accessibility, clipped text, overlap, broken formatting and token drift are found by the tool, so people review flows and judgement. |
| **Stress the content** | Long names, zero, negative and decimal values, empty lists and other scripts are generated, not written by hand. Failures are shrunk to the simplest case. |
| **Approve, then build** | An approved design exports a contract: tokens, data schema, states and fixtures. Implementation, in any framework, is checked against the same fixtures. |
| **Agents as first-class users** | Agents read and write designs through a local API, with no editor tab kept open. A person can always take over. |
| **Your files stay yours** | Designs are plain files in a Git repository on your machine. |

## Documentation

User documentation is at [beetlestance.com/design/docs](https://www.beetlestance.com/design/docs/).
The same docs ship in every installation at `/docs`, for example
`http://127.0.0.1:4570/docs/`. Their source is in [site/](site/astro.config.mjs).

## Relation to Beetle Lab

Beetle Design is a separate, standalone product. It needs no other Beetlestance
service. If [Beetle Lab](https://github.com/beetlestance/beetle-lab) is installed,
Beetle Design can later use its engines and history through Beetle Lab's public API.

## License

[MIT](LICENSE).
