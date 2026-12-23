# Backlog

Open work, one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- D2: [active plan](active/d2-live-workspace.md).
- Retention of old screenshot revisions (keep the last N, and any a comment or decision
  names) so storage does not grow without end.
- Imports from Penpot and code-native canvases into a design package (after D2).
- Recorded multi-step flows as design states (after D2).
- Access (roles, personal tokens, service accounts, audit), the MCP server and the agent
  skill, combined decisions and direct publishing of comment reports: see the
  [roadmap](roadmap.md).

## Known defects

- A future swipe handle needs keyboard and single-tap alternatives to dragging.
