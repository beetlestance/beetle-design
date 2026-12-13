# Engineering conventions

Purpose: keep responsibilities narrow, behaviour bounded and task context small. Adapted
from Beetle Lab's conventions; the rules apply from the first line of code.

## Module ownership

One module owns one responsibility and one reason to change. An adapter converts one
tool's output into a bundle manifest; a validator checks a manifest; a store reads bundle
files; a view renders. A function that reads files, validates, resizes images and renders
is several responsibilities even when it is short.

Each feature directory has an index of public entrypoints and a short `CONTEXT.md`:
inputs, outputs, effects, limits, failure behaviour and its focused test command. Only
public entrypoints cross feature boundaries. No import cycles, deep private imports,
parallel implementations or generic `utils` and `manager` buckets.

## Mechanical limits

| Scope | Limit |
| --- | --- |
| Handwritten production module | 400 physical lines |
| Function or method | 80 physical lines; cyclomatic complexity <= 10 |
| Function parameters | <= 5; use a named input object when richer |
| Test module | 500 lines |
| Authored document | 180 lines; contract 220; decision 80; `CONTEXT.md` 40 |

A limit is a guardrail, not evidence of good design. Splitting a function into forwarding
helpers to pass a limit does not pass review. Exceptions name the exact symbol, reason,
owner, review date and removal condition.

## Contracts and correctness

- Strict TypeScript; no implicit `any`; exhaustive tagged unions.
- Validate unknown input at every boundary: bundle manifests, files, HTTP and agent
  requests. JSON Schema is the source for wire and file shapes; generated types are
  checked for drift.
- Bundles and design files are untrusted. Enforce size, count and path limits before
  reading content; never follow a path outside the bundle.
- Never hide errors or fake success. "Not scanned" and "not captured" are states, not
  empty results.

## Interface rules

- The viewer passes WCAG 2.2 AA and works with keyboard only.
- Every case, cell and finding has a stable link.
- Reduced motion and focus behaviour are acceptance criteria, not polish.
- The product's own tokens follow the design package rules it asks of others:
  token-only colors and sizes, no hard-coded values in feature code.

## Prose

Write plain, specific sentences. Separate numbers from units. Keep identifiers and
commands in code formatting.
