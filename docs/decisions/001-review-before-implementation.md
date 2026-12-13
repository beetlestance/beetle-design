# Decision 001: review the design before implementation

Status: accepted, 13 December 2026.

## Decision

Beetle Design exists so that a product's interface is reviewed and approved before its
API, backend or production frontend is built. Design output is a specification to judge,
never production code to ship. An approval exports a contract (tokens, data schema,
states, fixtures, baseline screenshots) that implementation is built and checked against.

## Why

When an agent builds a product without an approved design and the result is wrong,
later changes are made as small, safe patches rather than by discarding work. Patches
pile up into workarounds and a product nobody can review. Discarding a design exploration
costs nothing; discarding a built feature with an API behind it costs days, so it is
rarely done. Moving the "discard freely" stage before implementation keeps it cheap.

A running product hides most of its states behind exact flows and data. A design shown
as a matrix shows them all at once, and can be stress-tested (long text, zero, negative,
empty, other scripts, every device) before any code depends on it.

## Alternatives

- Build first, refine the running product: rejected for the patch accumulation above.
- Ship design output as production code (code-native canvases that become the app):
  rejected as a goal. It ties the review to one framework and turns the design phase
  into implementation, losing the cheap discard.
- Keep designs in a vector tool only: rejected. Vector mock-ups cannot run content
  stress, accessibility or layout checks against real rendering.

## Consequences

The product's outputs are review decisions and contracts, not application code. Features
that generate production code are out of scope. The checks must run identically on the
design and on the later implementation, so a difference between them is a finding.

## Review triggers

Revisit if teams consistently skip approval and use the tool only after implementation,
or if a contract pack proves unusable by implementers.
