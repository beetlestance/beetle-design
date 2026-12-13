# Decision 007: checks run against the browser, not the source

Status: accepted, 13 December 2026. Applies from phase D3.

## Decision

Every check runs against rendered pages in a pinned browser, through the DOM and the
network. No check reads application source. The same checks run on a design package and
on an implementation, whatever framework built it.

Inputs, from least to most precise:

| Level | Needs | Gives |
| --- | --- | --- |
| 0 | A rendered page | Mutate text, numbers, lists and images in place |
| 1 | Page plus intercepted API responses | Mutate replies by observed type; exercises real formatting code |
| 2 | An API contract or content schema | Only values the contract allows; enum and error states generated |
| 3 | Rules from triage | "Badge hidden at zero is expected", "names are at most 80 characters" |

Implementations are served from build output plus a mock HTTP server generated from the
contract, so rare states are built from data rather than reached by clicking, and no
credentials are needed. Rules hold for any interface: no clipping without an ellipsis, no
overlap, no unintended collapse, no `NaN`, `undefined` or `[object Object]`, no console
errors, axe passes, warning and error tones never share the success hue in any skin.

## Why

Teams differ in framework and in how carefully they design. Browser-level checks work for
React, Vue, Svelte, Angular or plain HTML without per-framework code, and do not depend on
a good schema existing. A reviewer's triage ("bug", "expected", "can't happen") builds the
missing schema over time.

## Alternatives

- Source analysis per framework: rejected; one implementation per framework.
- Hand-written content profiles only: rejected; people miss the cases that break.
- URL-only testing against a live environment: kept as a smoke mode; it reaches only
  what one account's data shows.

## Consequences

Canvas-rendered frameworks (Flutter web, Compose for web) get weaker checks through the
accessibility tree or pixels. Server-rendered apps need the mock HTTP server, not browser
interception. Coverage is reported honestly: contract states never rendered are listed.

## Review triggers

Revisit if most target users ship canvas-rendered or native interfaces.
