# D2: live design packages

Status: proposed, for phase D2 ([roadmap](../roadmap.md)). Needs approval, then an approved
prototype of the screens (decision 001) before any API or backend work.

## Outcome

An agent pushes a **design package** (plain HTML and CSS, decision 005) instead of
screenshots. Beetle Design renders every screen in every state, skin, viewport and content
profile, and the reviewer judges it in the screens that exist today (Review, Matrix,
Coverage, Findings, compare, comments, decisions, export). On top of that, a **live frame**
shows the real page, so the reviewer can switch skin, viewport and content profile,
hover, scroll and read real text without waiting for a new push.

## How it fits what exists

The bundle model already has everything a design needs; D2 fills it from rendered pages.

| Bundle today | From a design package |
| --- | --- |
| Case | A screen in one declared state (`inbox`, `inbox/empty`, `inbox/menu-open`) |
| Skin | A skin in `tokens.json` |
| Viewport | A viewport in `design.json` |
| Variant | A content profile (fixture) other than the state's own |
| Shot | The page rendered by the pinned browser and captured |
| Revision | One pushed package; versions and comparison work as in D1 |

Because every render is also a shot with a SHA-256, comments, pins, decisions, "the
screenshot changed since you approved", revision comparison and comment export keep working
unchanged (decision 004: later phases still produce the manifest the viewer reads).

## Package

```text
design/
  design.json        name, skins, viewports, entry screen, content profiles
  tokens.json        colours, type, spacing, radii, shadows per skin
  content.schema.json  every content key with its type and limits (JSON Schema 2020-12)
  fixtures/<profile>.json  values for the content keys: ideal, empty, error, extreme
  styles/*.css       shared classes; token variables only
  components/<name>.html   reusable pieces, each one <template>
  screens/<id>.html  a screen: markup, content keys, components
  states.json        every screen × state the design claims, with its fixture and start condition
```

- **Tokens** are CSS custom properties generated from `tokens.json`, one set per skin.
  A raw colour or size in any CSS is refused at push.
- **Reuse** is plain HTML and CSS: shared classes in `styles/`, and components as
  `<template>` files that screens place with `<bd-use name="card">`. The runtime expands
  them before render. Nothing is versioned on its own: the package is the version, and each
  push is a revision (Git workspaces arrive in D5, decision 008).
- **Content** comes from keys (`data-k="run.name"`, lists with `data-each`), never literal
  copy, so content profiles and D4 mutation swap every value at once.
- **States** are a fixture plus an optional start condition the runtime applies before the
  page is shown: elements to open (`[data-open]`), a field's typed value, a scroll position.
  Recorded multi-step flows are not in D2.
- **Layout primitives** (stack, grid, cluster, slot, media) are classes from the runtime's
  stylesheet; free CSS is allowed but only with tokens.
- **No scripts** except the viewer-provided runtime (content binding, components, states).

## Rendering

- **Renderer**: a new optional compose service with a pinned Chromium, no network access, no
  Docker socket, read-only like the others. On push it renders every screen × state × skin
  × viewport (and each extra content profile the package asks to capture), captures PNGs
  and publishes them as the revision's shots through the existing upload steps. Without the
  service, design pushes are refused with a clear reason; screenshot pushes are unaffected.
- **Load is per push, not per person.** People viewing a design never start a server-side
  browser: their live frame renders in their own browser. The renderer runs one Chromium
  with a queue; pushes wait their turn (`BEETLE_DESIGN_RENDER_CONCURRENCY`, default 1, each
  extra page in parallel about 300–500 MB). Memory stays bounded however many reviewers or
  agents there are; many pushes at once only wait longer.
- **Only changed pages render.** Each render is keyed by the SHA-256 of everything it reads
  (screen, components, styles, tokens, fixture, state, skin, viewport, runtime and browser
  version). A key already rendered reuses its shot, so a push that changes one screen
  renders only that screen's views.
- **Live frame**: the browser shows the same page in an `<iframe sandbox="allow-scripts">`
  (opaque origin, no cookies, no same-origin access) served with
  `Content-Security-Policy: default-src 'none'` plus the package's own files and the
  runtime. Skin, viewport (frame width) and content profile switch in the frame without a
  new render.
- **Pins** stay coordinates on the captured shot. In the live frame they sit at the same
  coordinates when the frame matches a captured skin, viewport and profile; otherwise the
  frame says "Not captured: comments need a captured view" and offers the nearest one.

## Push

`POST /api/v1/imports/design` (the existing import route, decision 020) takes the package
as a .zip with the same limits, credentials, `dryRun` and staged publish. The dry run is the
agent's lint: refused tokens, unknown or untyped keys, fixtures outside the schema, states
naming missing screens, components that do not exist. A real push renders and publishes a
revision.

## Screens to prototype first

1. Review with a live frame: the captured shot and the live page side by side or toggled,
   with skin, viewport and content profile switches, and "Not captured" for uncaptured views.
2. Matrix of a design revision: skins × viewports, live or captured.
3. Push results: a dry run's refusals in the import dialog, and a revision's render progress
   and failures on Home.
4. Coverage for a design: states claimed against states rendered.

## Delivery, each step a release

1. Prototype the four screens and approve them.
2. Package schemas, the runtime, the `design` import adapter with its dry-run lint, and a
   sample design package (the Mossy sample rebuilt as a package).
3. The renderer service and publishing renders as revisions.
4. The live frame with switching and pins.

## Not in D2

Recorded flows; imports from Penpot or code-native canvases; checks (D3); content mutation
(D4); the agent API, locks and Git workspaces (D5); the contract export (D6); editing (D7).

## Decisions to take with this plan

- **Server-side renderer** (proposed): renders are reproducible and every existing review
  feature keeps working. The alternative, agents capturing their own screenshots and
  pushing them beside the package, needs no new service but lets shots and package drift
  apart and leaves D3 without its pinned browser (decision 007).
- **Live frame in D2** (proposed): the roadmap's D2 outcome. The alternative is captured
  shots only, with the live frame later.
