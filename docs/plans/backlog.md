# Backlog

Open work, one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- Designs: a pin on a list row or on a component used twice on a screen (each needs its own
  element id); Compare's changes rail covers the second page at phone width; `GET …/design/review`
  is not paginated.
- Try content's findings need tuning: measure "touches" between painted edges (text, background, border), not
  boxes with transparent padding; allow for a badge placed against its control; check what is really on top
  before reporting an overlap; say each problem in plain words, with minor ones folded away.
- A pinned browser on the server (about 1 GB of memory) that runs the same checks for agents with nobody
  watching, and gives everyone one reference result. Left out of D3 until it is needed.
- Access: a project Admin who is not an installation Admin manages that project's people through
  the API only (no screen); removing a project leaves a rule that covered only it empty; a
  service account cannot create a project (a CI's first upload needs it to exist).
- MCP sign-in: Client ID Metadata Documents (a client named by a URL the server fetches), which
  the MCP specification prefers to open registration.
- Behind a TLS proxy every visitor shares one address, so per-address limits (sign-in exchanges,
  MCP sign-in registration and pending requests) apply to the whole installation; trust the
  proxy's forwarded address (nginx `set_real_ip_from`) as an option.
- Contracts generator: `uniqueItems` on items without a `type` emits a broken import.
- Retention of old screenshot revisions (keep the last N, and any a comment or decision
  names) so storage does not grow without end.
- Recorded multi-step flows as design states.
- Combined decisions and direct publishing of comment reports: see the [roadmap](roadmap.md).
- A handoff's tokens in other formats, such as the Design Tokens Community Group's, once someone needs one: tokens here
  have no types, so each value's would have to be guessed.

- Directions: mixing parts of two is left to the agent; screenshots of an implementation have none; a
  direction's Review does not run Try content.

- A comment from an earlier version has a small picture only on a design and only when its part is gone; elsewhere it
  has a link to see it as it was.
- Directions: no **Pick** that is kept for everyone before the next version is made (it needs a stored field).

## Known defects

- The first look of a new check frame can measure text before the design's embedded font is ready, so a size in a
  finding differs by a few pixels from one run to the next.
- In Directions, the comments button on a column counts every screen; its panel lists the screen on view.
- A future swipe handle needs keyboard and single-tap alternatives to dragging.
