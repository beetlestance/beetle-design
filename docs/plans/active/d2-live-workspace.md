# D2: live design workspace

Status: active (approved 22 Dec 2026), phase D2 ([roadmap](../roadmap.md)). Next: an approved
prototype of the screens (decision 001) before any API or backend work.

## Outcome

A design lives inside Beetle Design as plain HTML and CSS (decision 005). An AI agent edits
it through the API with small, precise operations; people watch the page change live in a
sandboxed frame, switch skin, viewport and content profile, comment and approve. Nobody has
to read code, nothing is pushed, and no server-side browser is needed in D2.

## Workspace

A project is either a screenshot project (today) or a design. A design's files:

```text
design.json          name, skins, viewports, entry screen, content profiles
tokens.json          colours, type, spacing, radii, shadows per skin
content.schema.json  every content key with its type and limits (JSON Schema 2020-12)
fixtures/<profile>.json  values for the keys: ideal, empty, error, extreme
styles/*.css         shared classes; token variables only
components/<name>.html   reusable pieces, each one <template>
screens/<id>.html    a screen: markup, content keys, components
states.json          per screen: its states and the content profiles it claims
```

- **Tokens** become CSS custom properties, one set per skin; a raw colour or size is refused.
- **Reuse** is plain HTML and CSS: shared classes, and components placed with
  `<bd-use name="card">` and expanded by the runtime. One change to a token, class or
  component reaches every screen, so the agent edits once.
- **Content** comes from keys (`data-k="run.name"`, lists with `data-each`), never literal copy.
- **Content profiles** (ideal, empty, extreme, error) are fixtures that apply to every screen;
  the reviewer switches them for the whole design.
- **States** belong to one screen and describe only how its UI stands: a start condition such
  as an element open, a field's value or a scroll position (`default` has none). Each screen
  also claims the content profiles it handles. What a design covers is screen × state ×
  claimed profile. Recorded flows are later.
- **Stable element ids**: every element carries a short `data-id`, assigned by the server when
  missing and kept across edits, so edits, comments and diffs can name one element.
- **No scripts** except the viewer-provided runtime (content, components, states).

## Versions (internal)

Version control is an internal mechanism, never exposed or exported as a repository
(decision 008). File contents are blobs stored once by SHA-256 (the existing blob store); a
version is the list of path → hash, kept in the database. This works on SQLite or
PostgreSQL and on the volume or S3, with no Git and nothing new to back up.

- Every accepted edit makes a **checkpoint** (undo, history).
- A **named version** is made when the agent or a person finishes something, with its intent
  as the message. Comments, decisions and comparison use named versions, so nobody
  approves a page that is changing under them.
- Comparing two versions: the changed files and elements, and both pages live side by side.

## Precise, token-cheap agent editing

The API is shaped so an agent reads and sends only what a change needs.

- **Read small**: an outline (screens, states, components, tokens, keys, with element ids
  and one-line summaries) instead of whole files; one element's markup by id; one token; one
  fixture value; a search by text, class, key or id.
- **Edit by operation**, each naming its target, never by resending a file:

  | Operation | Example |
  | --- | --- |
  | Set a token | `color.accent` for skin `dark` to `#4f8cff` |
  | Set an element's attribute, class or content key | `el:7f2` class `stack gap-2` |
  | Insert, move or remove an element | insert `<bd-use name="card">` after `el:7f2` |
  | Replace text exactly once in a file | `old` must match once, as in a code edit |
  | Set a fixture value or schema limit | `empty.run.failures` to `0` |
  | Create a screen, state or component | `screens/settings.html` from a component |

- **Batches**: several operations in one request, applied all or none, against a base
  version (`If-Match`); a stale base is refused with the current version id, not the files.
- **Small answers**: the new checkpoint id and, per operation, accepted or a precise error
  (unknown id, raw colour at `styles/card.css:12`, key not in the schema, text matched
  twice). Files are never echoed back.
- **Feedback by element**: a reviewer's pin on the live page is stored with the element id
  under it, so a comment tells the agent exactly what to change without reading the screen.
- **What changed**: the agent can ask for the elements a version changed, to check its work
  without rereading files.
- **Locks** (decision 006): while an agent edits a screen it holds a lock with a heartbeat, so
  two agents never edit the same screen at once. People do not edit in D2, so there is no
  take-over; reviewers see the agent's activity read only ("Agent is editing Settings").
- The agent skill and the MCP server (roadmap: Agents) document and expose the operations,
  with examples. Each agent edits under its own token or service account, so locks and
  activity name the agent.

## Live view

- The page renders in the reviewer's own browser in an `<iframe sandbox="allow-scripts">`
  (opaque origin, no cookies) with `Content-Security-Policy: default-src 'none'` plus the
  design's files and the runtime. It updates within a second of each accepted edit.
- Skin, viewport (frame width) and content profile switch without reloading.
- **Matrix is the design's overview and entry**: skins × viewports live, one row per screen
  and state, for the content profile chosen, rendering only the cells on screen. Opening a
  screen or cell goes to Review for that screen.
- **Review works on one screen at a time**: only that screen's states (prev/next steps through
  them), only its comments, and the agent's activity when it edits that screen. Another
  screen is chosen from Matrix or the screen switcher.
- **Run** makes the page interactive: a trigger marked `data-opens="<id>"` opens the element a
  state's start condition opens, so clicking moves between that screen's states (Escape or a
  click outside goes back); fields accept typing. Pins are hidden while running. The runtime
  derives this from `states.json`; designs still carry no scripts.
- Coverage is a grid of screen × state × claimed profile; the reviewer's browser loads each
  combination in the background when a version opens and marks the ones that fail, with the
  reason. Combinations a screen does not claim are shown as not claimed, not as failures.
- Comments pin to an element and an offset within it, so pins follow the element when text
  or fonts differ between browsers.

## Screens to prototype first

1. Review of one screen: live frame, that screen's states and comments, Run, skin, viewport
   and profile switches, the agent's activity, named versions.
2. Comparing two versions: changed elements listed and both pages live side by side.
3. Matrix of a design, live, as its entry.
4. Coverage of a design: screen × state × profile, with failing combinations.

## Delivery, each step a release

1. Prototype the four screens and approve them.
2. Workspace files, internal versions, the runtime and the live frame; the Mossy sample as
   a design.
3. The editing API: outline, reads, operations, batches, validation, locks (shipped in 0.14.0
   on the push token; the agent skill and the MCP server come with the Agents phase, and each
   agent's own identity with Access).
4. Comments and decisions on named versions with element pins; version comparison.

## Later

Server-side pinned renderer and pixel comparison (D3, with the checks); content mutation
(D4); explorations (D5); contract export (D6); direct editing by people (D7);
imports from Penpot or code-native canvases; recorded flows.
