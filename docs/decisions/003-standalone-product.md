# Decision 003: standalone product

Status: accepted, 13 December 2026.

## Decision

Beetle Design is a public, standalone product like Beetle Lab. It runs on the user's
machine with no private service: no private CI, gateway, registry, secret store or
deployment tooling. CI is GitHub Actions in this repository. Releases publish to public
registries.

Beetle Lab is an optional integration. When it is installed, Beetle Design may run its
checks as Beetle Lab engines and keep their history there, through Beetle Lab's public
API only. Every feature works without it.

The design editor and review tool is a separate repository from Beetle Lab, not a
Beetle Lab engine.

## Why

Anyone must be able to clone, install and use the product, as with Beetle Lab. Private
infrastructure would make it unusable outside Beetlestance and couple its releases to
services it does not own.

An engine runs to completion: pinned, isolated, bounded, it produces a result and stops.
A design workspace is long-lived, interactive and stateful. Forcing the workspace into
the engine model would break both. The checks fit the engine model; the workspace does
not.

## Alternatives

- Ship inside beetle-lab as an engine: rejected for the lifecycle mismatch above.
- Depend on Beetle Lab for checks and history: rejected; it would make Beetle Lab a
  prerequisite for a design tool.
- Use a private CI and registry: rejected; public contributors could not reproduce the
  pipeline.

## Consequences

Beetle Design carries its own check runner. A later plan defines how the same checks are
packaged as Beetle Lab engines without duplicating their logic. Shared visual identity
with Beetle Lab is by convention, not by a shared package.

## Review triggers

Revisit if the check runner and Beetle Lab engines start to diverge in behaviour, or if
users ask for one installation of both.
