# Backlog

Open work, one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Several backend replicas: needs shared upload staging, job recovery and cross-instance
  locks for publication and cleanup (one instance per installation today).
- No tool moves data back from PostgreSQL to SQLite or from the bucket to the volume.
- SQLite runs on the backend's main thread; evaluate a database worker against measured
  contention.
- Synthetic screenshots of the import and upload screens for the design reference.
- D2 design packages: [proposed plan](proposed/design-package.md); interactive states,
  reusable components and imports are open.
- Team review (decision 022 stage 3) and direct publishing of comment reports: see the
  [roadmap](roadmap.md).

## Known defects

- Review and Matrix have no narrow layout: below 760 px the screens, theme and Help controls
  are hidden, the dock is wider than the window and panels cover the review loop, so 200 %
  zoom and 320 px reflow fail.
- At 320 px Home cuts off the theme switch.
- Export comments' footer buttons cover its format choices at 640 × 400.
- Text fields use the neutral ring (about 1.2:1 contrast); a 3:1 boundary changes the approved
  chrome and needs a design decision first.
- A future swipe handle needs keyboard and single-tap alternatives to dragging.
