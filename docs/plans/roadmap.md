# Roadmap

Status: accepted, 13 December 2026. Open questions are in the
[backlog](backlog.md).

## Accepted direction

Beetle Design is where a product's interface is reviewed and approved **before** its
API and backend are built ([decision 001](../decisions/001-review-before-implementation.md)).
Agents produce most designs; people judge them. The tool's job is to show every state
at once, find mechanical problems automatically, and turn an approval into a contract
that implementation is checked against.

It is a standalone public product ([decision 003](../decisions/003-standalone-product.md)):
self-hosted, plain files in a Git repository, no Beetlestance infrastructure. It is built
for teams, delivered in stages ([decision 022](../decisions/022-identity-then-teams.md)):
one owner who reviews today, then viewers, then team review. Beetle Lab is an optional integration.

## Delivery phases

Each phase is useful on its own and ends with a release.

| Phase | Scope | Outcome |
| --- | --- | --- |
| D0 | [Screenshot viewer](../system/README.md#web) and [review state](../system/review.md), shipped in v0.1.0 | Review one case at a time at full size, with the matrix for overview, coverage and findings. Decisions and comments saved in `review.json`, which agents read and resolve in one pass. First input: Beetle Lab's screenshot suite. |
| D1 | [Revision comparison](../system/comparison.md) (shipped in v0.4.0), [comment export](../system/comment-export.md) (built, unreleased) and identity | Compare two bundles (before and after) with changed shots first; export open comments as Markdown for pull request threads or issues ([decision 021](../decisions/021-comment-export-copy-first.md)); comments and decisions record who made them. |
| D1.1 | [Viewers](../system/security.md#viewers) (built, unreleased) | The owner allows more people by email or domain to sign in read only, so exported links open for them ([decision 022](../decisions/022-identity-then-teams.md)). |
| D2 | Live design package | Render [design packages](proposed/design-package.md) in a sandboxed frame instead of only screenshots: skins, viewports and content profiles switched live. |
| D3 | Built-in checks | Accessibility, layout rules (clipping, overlap, collapse, overflow), formatting rules (`NaN`, `undefined`, signs and decimals), status-tone semantics and token drift, run on every version. |
| D4 | Content mutation | Generated content per field type, shrunk failures, triage into "bug", "expected" or "can't happen", robustness score ([decision 007](../decisions/007-black-box-checks.md)). |
| D5 | Agent access and workspace | Local HTTP and MCP API for agents, locks a person can take over, Git-backed versions and explorations with plain-language history ([decisions 006](../decisions/006-headless-agent-access.md), [008](../decisions/008-git-backed-workspace.md)). |
| D6 | Approval and contract export | An approved version exports tokens, data schema, state list, fixtures and baseline screenshots for implementation. |
| D7 | Light direct editing | Change props of layout primitives (gap, size, variant, token) on the canvas, written back to the files. |

D2 to D4 can be reordered after D1 ships, depending on which review pain is largest.

## After the core phases

Planned, not dropped. Each gets its own plan when its turn comes.

| Work | Outcome |
| --- | --- |
| Team review | Reviewers who comment and decide, roles beyond Viewer, how several reviewers' decisions combine, per-person sessions and an access audit ([decision 022](../decisions/022-identity-then-teams.md)). Comes before D5, whose locks need more than one person. |
| Direct publishing | Post the comment report to a pull request or issue from Beetle Design through a GitHub App, update it on the next export; other providers after ([decision 021](../decisions/021-comment-export-copy-first.md)). |

## Out of scope

- Generating production application code. Implementation is a separate step that
  consumes the contract.
- A freeform vector canvas. Penpot or Figma stay for loose early exploration.
- Native mobile rendering. A later engine may cover it; web rendering comes first.
- A hosted service. Every installation is self-hosted; teams sign in to their own.

## Prototype before implementation

D0's chosen viewer combined focused Review with Matrix for overview. For new interface
work, follow the [engineering workflow](../engineering/workflow.md) for plan and prototype
approval.
