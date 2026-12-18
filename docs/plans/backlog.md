# Backlog

Open work, one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- No tool moves data back from PostgreSQL to SQLite or from the bucket to the volume.
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- D2 design packages: [proposed plan](proposed/design-package.md); interactive states,
  reusable components and imports are open.
- Team review (decision 022 stage 3) and direct publishing of comment reports: see the
  [roadmap](roadmap.md).

## Known defects

- A future swipe handle needs keyboard and single-tap alternatives to dragging.
