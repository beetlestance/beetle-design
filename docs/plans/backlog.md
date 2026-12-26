# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- Designs: a pin on a list row or on a component used twice on a screen (each needs its own
  element id); Compare's changes rail covers the second page at phone width; `GET …/design/review`
  is not paginated.
- Break UI: conditions are looked at only at the widest viewport; an answer to a finding that stands for several
  fields covers only the field it names; findings cannot be grouped by condition.
- A pinned browser on the server (about 1 GB of memory) that runs the same checks for agents with nobody
  watching, and gives everyone one reference result. Left out of D3 until it is needed.
- Access: a project Admin who is not an organisation Admin manages that project's people through
  the API only (no screen); a service account cannot create a project (a CI's first upload needs
  it to exist); organisations and members have no command or MCP tool (browser only).
- MCP sign-in: Client ID Metadata Documents (a client named by a URL the server fetches), which
  the MCP specification prefers to open registration.
- Behind a TLS proxy every visitor shares one address, so per-address limits (sign-in exchanges,
  MCP sign-in registration and pending requests) apply to the whole installation; trust the
  proxy's forwarded address (nginx `set_real_ip_from`) as an option.
- Contracts generator: no references between schemas, so the review answer keeps its own copy of a comment and each new
  field must be added to both.
- Contracts generator: `uniqueItems` on items without a `type` emits a broken import.
- A handoff's tokens in other formats, such as the Design Tokens Community Group's, once someone needs one: tokens here
  have no types, so each value's would have to be guessed.
- Directions: screenshots of an implementation have none; a variant has no Break UI.
- A comment from an earlier version has a small picture only on a design and only when its part is gone; elsewhere it
  has a link to see it as it was.

## Known defects

- Long names in the Matrix filter panel make it scroll sideways.
- Compare variants with Play on, in a window about 800 px wide: the bottom bar takes two rows.
- `design create .` is refused; a folder's name or full path works.
- Comparing with an earlier version, the Changes tab lists the whole design's changes, not those of the screen on view.
