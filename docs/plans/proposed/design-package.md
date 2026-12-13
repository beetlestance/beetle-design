# Design package

Status: proposed, 12 December 2026. Not needed for D0; read and written from phase D2
([roadmap](../roadmap.md)). Recorded now so the D0 bundle format does not block it.

## Outcome

A design is a folder of plain files that any agent or person can write, any browser can
render, and the checks can test, without committing to an application framework
([decision 005](../../decisions/005-framework-neutral-design-package.md)).

## Layout

```text
design/
  design.json            name, version, skins, viewports, entry screens
  tokens.json            colors, type, spacing, radii, shadows per skin (single source)
  content.schema.json    every content key with its type and limits (JSON Schema 2020-12)
  fixtures/              named data sets: ideal, empty, error, extreme, saved failures
  screens/<id>.html      markup using layout primitives and content keys
  screens/<id>.css       styles using token variables only
  states.json            every screen × state the design claims to cover
  flows.json             which action on which screen leads where
```

## Rules

| Rule | Why |
| --- | --- |
| Styles use token variables only; raw colors and sizes are lint errors | Skins switch completely; no drift like the hard-coded colors found in Beetle Lab's Penpot file |
| Text and numbers come from content keys, never literal copy | Content profiles and mutation can swap every value at once |
| Layout uses a small set of primitives (stack, grid, text, slot, media) | Canvas edits in D7 map to properties, and agent output stays consistent |
| Every content key has a type in `content.schema.json` | The schema becomes the draft API contract at approval |
| Every screen lists its states in `states.json` | Missing states are reported, not discovered in production |
| No scripts beyond a small viewer-provided runtime | Rendering stays sandboxable and deterministic |

## Content keys and profiles

Each key has a type with limits, for example:

```json
{
  "run.name":     { "type": "string", "minLength": 1, "maxLength": 80 },
  "run.p95":      { "type": "number", "minimum": 0, "unit": "ms" },
  "run.failures": { "type": "integer", "minimum": 0 },
  "run.notes":    { "type": ["string", "null"] }
}
```

Fixtures fill the keys for named states. Content mutation (D4) generates values within
these limits; a reviewer marking a failure "can't happen" tightens a limit here.

## At approval (D6)

An approved version exports a contract pack: `tokens.json`, the data schema derived from
`content.schema.json`, `states.json`, the fixtures and baseline screenshots of every
state. Implementation in React, Vue or anything else imports the tokens, is tested with
the same fixtures, and is compared with the baselines by the same checks.

## Open points

- Whether screens may include components defined once and reused, and how those are
  versioned.
- How interactive states (menu open, dialog, typed input) are described: a state with
  a fixed DOM condition, or a short recorded flow.
- Import from existing tools: Penpot tokens export and HTML from code-native canvases.
