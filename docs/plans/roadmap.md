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
| One Review for everything | Being drawn | Design and implementation share one page in Review, Matrix, Checks and Compare, and nothing moves on switching. Directions become variants, compared and picked per screen inside Review. Checks become one list of problems, worst first. Every state the app can show is in its design |
| Inspect | Being drawn | Three modes in Review: Comment, Inspect and Play. Inspect shows a part's text, spacing, look, content limits, tokens and behaviour, and the distance to another part |
| Components: content, styles and motion | No plan yet | A component in a design keeps its markup, styles and motion together and can take different content on each screen: a menu with other rows, a card with another body. A menu, panel or dialog is drawn once, its opening and closing are written once, and a change reaches every screen. Named motions, with durations and easings as tokens, can be reused by any component. Break UI and Inspect name the component a part comes from |
| Prototype and motion | No plan yet | Run becomes a prototype: a press goes to another screen or state, with a start, back, restart and a link to a flow, full screen and on a phone. The design says how one screen or state changes into the next, using the motions its components already have. Transitions can be replayed, slowed down and commented on, and checks find links that lead nowhere and motion that ignores "reduce motion" |
| Looks | To be drawn and approved | A design can have several looks, such as flat, glass or clay, chosen apart from its themes. A look sets only token values, now also for materials (surface, edge, shadow, blur), so no screen changes. Looks are compared side by side, each with its own contrast check, and Checks name the values that no look can change |
| Direct editing (D7) | No plan yet | The values Inspect shows can be changed in the same panel: spacing, size, type and colour, picked from the design's tokens and written back to the files |
| Token check | No plan yet | The design owns the tokens. The app's token file is uploaded with its screenshots, and Checks list each value that differs from the approved design. Nothing is synced from the app by itself |

## Later

- Combined decisions: a version approved only when the required reviewers agree.
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
