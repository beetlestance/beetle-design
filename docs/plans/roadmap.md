# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

## Phases

Each phase ends with a release. D2 to D4 may be reordered by which review pain is largest.

| Phase | Outcome |
| --- | --- |
| D0, shipped | Screenshot viewer (Review, Matrix, Coverage, Findings) and review state in `review.json` |
| D1, shipped | Revision comparison, comment export, identity; then read-only Viewers |
| D2 | [Design packages](proposed/design-package.md) pushed instead of screenshots, rendered by a pinned browser into revisions, and shown live in a sandboxed frame: skins, viewports and content profiles switched live |
| D3 | Built-in checks on every version: accessibility, layout (clipping, overlap, overflow), formatting (`NaN`, `undefined`), status tones, token drift; run against the rendered page, never the source |
| D4 | Content mutation per field type, shrunk failures, triage into bug, expected or can't happen |
| D5 | Local HTTP and MCP API for agents, with locks a person can take over; Git-backed versions and explorations in plain words |
| D6 | An approved version exports tokens, data schema, states, fixtures and screenshots for implementation |
| D7 | Light direct editing of layout primitive properties, written back to the files |

## After the core phases

- Team review: reviewers who comment and decide, roles beyond Viewer, combined decisions,
  per-project access and an access audit. Comes before D5.
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
