# Roadmap

Beetle Design is where a product's interface is reviewed and approved before its API and
backend are built (decision 001). Agents produce most designs; people judge them. It is
self-hosted and standalone (decision 003), and built for teams in stages (decision 022).

Only work that is not released yet is listed here. What shipped is in the
[changelog](../../CHANGELOG.md), and how it works is in [system](../system/README.md).

## Next, in order

Status on 26 Dec 2026. Each one ends with a release.

| Work | Status | Outcome |
| --- | --- | --- |
| Components in the app | To be drawn and approved | Components are listed in the left panel, each alone and commented on once. Inspect says how many screens use one. Checks name parts nobody uses, copies made by hand, and styling a look could not reach |
| Prototype and motion | No plan yet | Play becomes a prototype: a press goes to another screen or state, with a start, back, restart and a link to a flow, full screen and on a phone. The design says how one screen or state changes into the next, using the motions its components already have. Transitions can be replayed, slowed down and commented on, and checks find links that lead nowhere and motion that ignores "reduce motion" |
| Looks | To be drawn and approved | A design can have several looks, such as flat, glass or clay, chosen apart from its themes. A look sets token values, now also for materials (surface, edge, shadow, blur), and, where a value is not enough, a component's style; no screen changes. Looks are compared side by side, each with its own contrast check, and Checks name the values that no look can change |
| Direct editing (D7) | No plan yet | The values Inspect shows can be changed in the same panel: spacing, size, type and colour, picked from the design's tokens and written back to the files |
| Token check | No plan yet | The design owns the tokens. The app's token file is uploaded with its screenshots, and Checks list each value that differs from the approved design. Nothing is synced from the app by itself |

## Later

- Combined decisions: a version approved only when the required reviewers agree.
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
