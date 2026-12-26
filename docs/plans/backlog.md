# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- Designs: a comment on a list row cannot be told from one on another row of the list; `GET …/design/review`
  is not paginated.
- Break UI: an answer to a finding that stands for several fields covers only the field it names;
  findings cannot be grouped by condition.
- A pinned browser on the server (about 1 GB of memory) that runs the same checks for agents with nobody
  watching, and gives everyone one reference result. Left out of D3 until it is needed.
- Access: a project Admin who is not an organisation Admin manages that project's people through
  the API only (no screen); a service account cannot create a project (a CI's first upload needs
  it to exist); organisations and members are changed in the browser only (a command and an MCP
  tool list organisations).
- MCP sign-in: Client ID Metadata Documents (a client named by a URL the server fetches), which
  the MCP specification prefers to open registration.
- Contracts generator: no references between schemas, so the review answer keeps its own copy of a comment and each new
  field must be added to both.
- Contracts generator: `uniqueItems` on items without a `type` emits a broken import.
- A handoff's tokens in other formats, such as the Design Tokens Community Group's, once someone needs one: tokens here
  have no types, so each value's would have to be guessed.
- Directions: screenshots of an implementation have none; a variant has no Break UI.
- A comment from an earlier version has a small picture only when its screenshot or part is gone; on a design, one
  that moved has a link to see it as it was, and one still in place has neither.
