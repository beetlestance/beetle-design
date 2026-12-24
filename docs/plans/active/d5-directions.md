# D5: directions

Status: approved. Steps 1 and 2 are done (0.30.0); step 3 is open.

## What it is for

Before a design is settled, people want to see two or three different ideas for the same screens,
live and side by side, and pick one. A design has one line of versions, so without this an agent can
only replace one idea with the next.

A **direction** is a named alternative to the design, such as "Quieter" or "Dense table". It starts
from the design as it is, an agent changes it, and the design itself stays untouched until an Admin
chooses.

## How it works

1. **Ask.** Someone tells an agent "Show me three directions for Home". The agent starts each with a
   name and one sentence that says what is different and why.
2. **Look.** A **Directions** screen shows the same screen, state, skin and size in every direction,
   side by side and live, with today's design first.
3. **Comment.** People comment on a direction as on a design; the agent fixes it there.
4. **Choose.** "Use this direction" makes it the design's next version. The others are closed, not
   deleted.

## Rules

- At most 4 open directions in a project. A name has at most 40 characters, the sentence 160.
- A direction covers the whole design and holds only the files it changed; the rest follows the
  version it started from.
- Choosing merges by whole file. A file changed in both the design and the direction refuses the
  choice and is named. Beetle Design never merges inside a file.
- Approvals, handoff and Compare with design use the design only.
- Only Admins choose or remove a direction. A closed one is not reopened.
- No new token or permission: **edit designs** starts and edits, **comment and decide** comments.

## Screens (step 3)

- **Directions**: columns side by side, one state and size at a time; in a grid at desktop size, two
  at a time on a tablet, one with a switcher on a phone. It opens on the first screen that differs.
- **A direction in Review**: the usual Review with its name in the path and "Use this direction";
  Review and Directions tabs only, no Approve or Request changes.
- **None yet**: one sentence to say to an agent, ready to copy.

## Steps

| Step | What | Release |
| --- | --- | --- |
| 1 | The screens drawn as a design and approved | Done |
| 2 | Store and API, MCP tools, command and skill ([designs](../../system/designs.md#directions)) | 0.30.0 |
| 3 | The Directions screen, comments, "Use this direction", user docs for them | 0.31.0 |

## Left out

- Mixing parts of two directions: ask the agent for "A, with B's header".
- Directions for screenshots of an implementation.
- Beetle Design inventing directions itself.
