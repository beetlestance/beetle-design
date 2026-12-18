# Decision 023: The approved prototype is the design reference

Status: accepted, 16 December 2026. Reference screenshots: [design/](../design/README.md).

## Context

D0 was built from the viewer plan's text, not checked against the prototype that was
approved. Where the text was loose or silent, the build took the simpler path: text labels
where the prototype has icons with tooltips, no theme button, a Matrix filter card where
the prototype has a side panel, the Matrix tools at the bottom where the prototype puts
them and the counts across the top. The visual checks compare the app with its own
earlier screenshots, so they kept the drift in place instead of catching it. The D1
prototypes were then drawn from the app and inherited it.

## Decision

- **The approved prototype is the reference for the interface.** Its screenshots are
  committed under `docs/design/reference/`, one per screen and theme, because the
  prototype itself is a throwaway file outside the repository.
- **A difference from the reference is a decision, never a shortcut.** A pull request that
  changes a screen compares it with its reference screenshot. Any intended difference is
  listed in [design/](../design/README.md) with its reason, or gets a decision record if it
  changes a rule; an unlisted difference is a defect.
- **New prototypes start from the reference.** A prototype for a new feature reuses the
  approved prototype's styles and components, not the app's, and adds only what the
  feature needs. Once an option is approved, the others are deleted so only the chosen
  design remains.
- **The reference changes only with approval.** When a new screen or change is approved,
  its screenshots replace the old ones in the same pull request as the approval.

## Consequences

- The reference guards the design and is reviewed in an interface pull request. There are no
  visual baselines (removed December 2026 with every test).
- The D0 differences found on 16 December 2026 are listed in
  [design/](../design/README.md) and are fixed, not accepted.
