# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

## Phases

Each phase ends with a release. Status on 24 Dec 2026.

| Phase | Status | Outcome |
| --- | --- | --- |
| D0 | Shipped | Screenshot viewer (Review, Matrix, Coverage, Findings) and review state in `review.json` |
| D1 | Shipped | Revision comparison, comment export, identity; then read-only Viewers |
| D2 | Shipped, 0.13.0 to 0.15.0 | Live design workspace: designs as HTML and CSS inside Beetle Design, edited by agents through precise API operations, watched live in a sandboxed frame with skins, viewports and content profiles switched live; internal versions |
| Access | Shipped, 0.16.0 to 0.18.0 | Many people and many agents. Roles Owner, Admin, Reviewer and Viewer, per installation and per project (decision 022 stage 3, team review). Personal access tokens with an expiry and permissions (read, review, edit designs, upload) replace the single push token. Service accounts: machine identities registered from the OpenID Connect provider's client credentials. An audit list of sign-ins, token use and access changes; every route declares its permissions |
| Agents | Shipped, 0.19.0 to 0.20.1 | An MCP server at `/mcp`, a client of the public API with the caller's token, never a second path to the data; browser sign-in for MCP clients (OAuth 2.1 with PKCE and dynamic client registration). An agent skill the installation serves for download, describing the editing operations with examples |
| D3 | Shipped, 0.21.0 to 0.23.0 | Built-in checks on the live page, in the sandboxed frame: accessibility, layout (clipping, overlap, overflow), formatting (`NaN`, `undefined`), status tones, token drift; never the source. One project holds the live design and its implementation's uploaded screenshots, with a toggle in every view and a comparison of the two. Rendered differences between versions. A browser on the server that runs them for agents was left out ([backlog](backlog.md)) |
| D4 | Shipped, 0.24.0 to 0.25.0 | Content mutation per field type, shrunk failures, triage into bug, expected or can't happen |
| D5 | [In progress](active/d5-directions.md): store and API in 0.30.0, screens to come | Directions: named alternatives to a design, shown side by side, one of which becomes its next version |
| D6 | Shipped, 0.26.0 to 0.28.0 | An approved version is handed off as one .zip, or file by file over MCP: its screens with their approval, live in one page that needs no sign-in, with the tokens, content schema, states and fixtures behind them. What is built names that version and pairs with it by id. Results name the browser they were seen in |
| D7 | No plan yet | Light direct editing of layout primitive properties, written back to the files |

## After the core phases

- Combined decisions: a version approved only when the required reviewers agree (after
  Access).
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
