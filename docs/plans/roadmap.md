# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

## Phases

Each phase ends with a release. Status on 24 Dec 2026. D3 and D4 may be reordered by which review pain is largest.

| Phase | Status | Outcome |
| --- | --- | --- |
| D0 | Shipped | Screenshot viewer (Review, Matrix, Coverage, Findings) and review state in `review.json` |
| D1 | Shipped | Revision comparison, comment export, identity; then read-only Viewers |
| D2 | Shipped, 0.13.0 to 0.15.0 | Live design workspace: designs as HTML and CSS inside Beetle Design, edited by agents through precise API operations, watched live in a sandboxed frame with skins, viewports and content profiles switched live; internal versions |
| Access | Shipped, 0.16.0 to 0.18.0 | Many people and many agents. Roles Owner, Admin, Reviewer and Viewer, per installation and per project (decision 022 stage 3, team review). Personal access tokens with an expiry and permissions (read, review, edit designs, upload) replace the single push token. Service accounts: machine identities registered from the OpenID Connect provider's client credentials. An audit list of sign-ins, token use and access changes; every route declares its permissions |
| Agents | Shipped, 0.19.0 to 0.20.1 | An MCP server at `/mcp`, a client of the public API with the caller's token, never a second path to the data; browser sign-in for MCP clients (OAuth 2.1 with PKCE and dynamic client registration). An agent skill the installation serves for download, describing the editing operations with examples |
| [D3](active/d3-live-checks.md) | In progress: checks shipped in 0.21.0, Design or Implementation in 0.22.0, rendered differences, clipping and overlap in 0.23.0; left: whether agents get a runner (step 5) | Built-in checks on the live page, in the sandboxed frame: accessibility, layout (clipping, overlap, overflow), formatting (`NaN`, `undefined`), status tones, token drift; never the source. One project holds the live design and its implementation's uploaded screenshots, with a toggle in every view and a comparison of the two. Rendered differences between versions. Optionally, a pinned browser that runs the same checks for agents |
| [D4](active/d4-content-mutation.md) | In progress: trying content shipped in 0.24.0; next: sorting what breaks (step 3) | Content mutation per field type, shrunk failures, triage into bug, expected or can't happen |
| D5 | No plan yet | Explorations (parallel directions) in plain words |
| D6 | No plan yet | An approved version exports tokens, data schema, states, fixtures and screenshots for implementation |
| D7 | No plan yet | Light direct editing of layout primitive properties, written back to the files |

## After the core phases

- Combined decisions: a version approved only when the required reviewers agree (after
  Access).
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
