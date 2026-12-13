# Decision 006: headless agent access with takeover locks

Status: accepted, 13 December 2026. Applies from phase D5.

## Decision

Agents read and write designs through a local HTTP API and an MCP server that operate on
the workspace files directly. No editor window or browser tab has to stay open for an
agent to work.

While an agent changes part of a design (a screen, a component or a state), it holds a
lock on that part:

- People can view and comment on a locked part; comments queue for the agent.
- A person can unlock at any time. The agent stops cleanly, finishing or cancelling its
  current write, and its partial work is saved as a separate exploration, never discarded.
- On resuming, the agent rereads the current files before writing.
- A lock carries a heartbeat and expires after about 30 to 60 seconds without one, so a
  crashed agent never freezes the design.
- The canvas shows what is locked and what the agent says it is doing.

## Why

The Penpot MCP plugin only works while a Penpot file is open in a browser tab with the
plugin connected. In practice this was the main friction: sessions dropped, the session
had to be named explicitly, and a person had to babysit a tab for an agent to work.

A simple lock is easier to reason about than real-time merging and keeps the person in
charge. Saving interrupted work keeps takeover free of loss.

## Alternatives

- Plugin bridge into a running editor (the Penpot model): rejected for the friction above.
- Real-time merging (CRDT) between people and agents: deferred; complex, and locks cover
  the common case.
- Each agent task on its own exploration, merged later: kept as the default for large
  tasks; locks are for work on the shared version.

## Consequences

The workspace needs a lock table, heartbeat expiry and atomic file writes. The API is
the same for every agent; the product's own assistant gets no private shortcut.

## Review triggers

Revisit if lock contention becomes common, or if people need to edit the same screen as
an agent at the same moment.
