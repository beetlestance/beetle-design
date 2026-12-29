# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

Only work that is not released yet is listed here. What shipped is in the
[changelog](../../CHANGELOG.md), and how it works is in [system](../system/README.md).

## Next, in order

Status on 29 Dec 2026. Each one ends with a release.

| Work | Status | Outcome |
| --- | --- | --- |
| Looks | To be drawn and approved | A design can have several looks, such as flat, glass or clay, chosen apart from its themes. A look sets token values, now also for materials (surface, edge, shadow, blur), and, where a value is not enough, a component's style; no screen changes. Looks are compared side by side, each with its own contrast check, and Checks name the values that no look can change |
| Direct editing (D7) | No plan yet | The values Inspect shows can be changed in the same panel: spacing, size, type and colour, picked from the design's tokens and written back to the files |

## Later

- Drift: a list in Checks of where the app differs from its design, state by state. It compares the final
  styles (colour, font, padding, radius, border, size) of the elements the app marks with a component's
  name, saved beside each screenshot, and names the components it did not find. Comparing pictures was tried
  and dropped: it flagged nearly every state, mostly for other sample data.
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
