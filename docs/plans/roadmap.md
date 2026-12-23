# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

## Phases

Each phase ends with a release. D3 and D4 may be reordered by which review pain is largest.

| Phase | Outcome |
| --- | --- |
| D0, shipped | Screenshot viewer (Review, Matrix, Coverage, Findings) and review state in `review.json` |
| D1, shipped | Revision comparison, comment export, identity; then read-only Viewers |
| D2, shipped | Live design workspace: designs as HTML and CSS inside Beetle Design, edited by agents through precise API operations, watched live in a sandboxed frame with skins, viewports and content profiles switched live; internal versions |
| Access, shipped | Many people and many agents. Roles Owner, Admin, Reviewer and Viewer, per installation and per project (decision 022 stage 3, team review). Personal access tokens with an expiry and permissions (read, review, edit designs, upload) replace the single push token. Service accounts: machine identities registered from the OpenID Connect provider's client credentials. An audit list of sign-ins, token use and access changes; every route declares its permissions |
| Agents, shipped | An MCP server at `/mcp`, a client of the public API with the caller's token, never a second path to the data; browser sign-in for MCP clients (OAuth 2.1 with PKCE and dynamic client registration). An agent skill the installation serves for download, describing the editing operations with examples |
| [D3](active/d3-live-checks.md) | Built-in checks on the live page, in the sandboxed frame: accessibility, layout (clipping, overlap, overflow), formatting (`NaN`, `undefined`), status tones, token drift; never the source. One project holds the live design and its implementation's uploaded screenshots, with a toggle in every view and a comparison of the two. Rendered differences between versions. Optionally, a pinned browser that runs the same checks for agents |
| [D4](proposed/d4-content-mutation.md) | Content mutation per field type, shrunk failures, triage into bug, expected or can't happen |
| D5 | Explorations (parallel directions) in plain words |
| D6 | An approved version exports tokens, data schema, states, fixtures and screenshots for implementation |
| D7 | Light direct editing of layout primitive properties, written back to the files |

## After the core phases

- Combined decisions: a version approved only when the required reviewers agree (after
  Access).
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
