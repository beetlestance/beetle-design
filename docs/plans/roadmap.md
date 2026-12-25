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
| The app matches its design | Being tried | Review, Matrix, Compare, Directions and Break UI look and work as drawn, on tablets and phones too. Break UI marks on the page what it lists for that size |
| Organisations | Built, to be released | Organisations hold projects and people, with a role on the organisation or on chosen projects. Whoever signs in first joins with no access and is given a role; invites are not needed |
| Directions, part by part | To be drawn and approved | Pick the direction to use for each screen, kept for everyone; comments counted for the screen on view |
| Fewer old screenshots | To be approved | Keep the newest screenshot revisions, and any with an open comment or an approval, so storage does not grow without end |
| Prototype and motion | No plan yet | Run becomes a prototype: a press goes to another screen or state, with a start, back, restart and a link to a flow, full screen and on a phone. The design says how one screen or state changes into the next, with durations and easings as tokens. Transitions can be replayed, slowed down and commented on, and checks find links that lead nowhere and motion that ignores "reduce motion" |
| Direct editing (D7) | No plan yet | Light editing of layout properties on the page, written back to the files |

## Later

- Combined decisions: a version approved only when the required reviewers agree.
- Direct publishing of the comment report to a pull request or issue through a GitHub App
  (decision 021).

## Out of scope

Generating production code; a freeform vector canvas; native mobile rendering (for now); a
hosted service.
