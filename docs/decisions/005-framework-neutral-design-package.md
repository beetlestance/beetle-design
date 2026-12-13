# Decision 005: framework-neutral design package

Status: accepted, 13 December 2026.

## Decision

A design is a folder of plain files: HTML and CSS screens built from a small set of
layout primitives, `tokens.json`, a content schema, fixtures, a state list and a flow
map ([plan](../plans/proposed/design-package.md)). It is not React, Vue or any
application framework, and not a proprietary binary format.

## Why

The design is reviewed before implementation, so it must not commit the product to a
framework. Plain HTML and CSS render in any browser, which lets the same checks run on
the design and on the implementation. Text files diff in Git and any agent can write them.

Content keys with types make the design stress-testable and become the draft API
contract. Token-only styles make skins switch completely; Beetle Lab's Penpot file showed
what happens otherwise (4,242 hard-coded fills on its Screens page, matching one skin only).

Constrained primitives keep agent output consistent and let canvas edits map to
properties rather than free CSS.

## Alternatives

- Write designs in the team's framework: rejected; it ties review to implementation.
- Vector or proprietary scene format (Penpot, Figma, `.pen`): rejected as the source
  of truth; such formats cannot run content or layout checks against real rendering.
  Import from them is still possible.
- Free HTML and CSS without constraints: rejected; edits cannot be written back
  reliably and output drifts.

## Consequences

Implementers translate approved screens into their framework; the contract pack and the
shared checks keep them honest. Rich interactive prototypes (animations, complex
gestures) are limited to what the small runtime supports.

## Review triggers

Revisit if the primitives cannot express real product screens without escape hatches,
or if teams need component reuse that the format cannot version.
