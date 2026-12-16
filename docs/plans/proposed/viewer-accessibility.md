# Viewer accessibility follow-ups

Status: proposed, 15 December 2026. The D0 viewer ships with the automated coverage
described in [browser checks](../../system/browser-checks.md).

## Outcome

A reviewer can open and review every case, compare references, pin comments and make
decisions with a keyboard, a screen reader, magnification or touch. Keep the screenshot
clear of permanent controls, use neutral chrome, and keep shortcuts available to
reviewers who rely on them. See [decision 012](../../decisions/012-neutral-viewer-chrome.md).

## Follow-ups

- Offer a persistent **Show labels** setting for icon controls and make label discovery
  work on touch. Decide whether to introduce it in the first-use guide.
- Allow single-character shortcuts to be disabled or remapped. Keep them inactive while
  typing. Define the alternative shortcut set during review.
- Add keyboard placement for a pinned comment with a movable point and an explicit
  confirmation. The existing keyboard comment action opens an unpinned composer.
- Verify focus is visible and unobscured over the screenshot and around floating panels.
  Check panel focus restoration, dialog focus containment, tab navigation and dock
  navigation. Verify the auto-hide dock remains available on touch and while focused.
- Verify status cues without colour, accessible names and states, screenshot alternative
  text, text equivalents for pins and findings, and announcements for case changes and
  saved decisions.
- Verify tooltip dismissal and persistence, 24 × 24 CSS px targets, 200% zoom, reflow
  at 320 CSS px and reduced motion. If a future comparison uses a swipe handle, provide
  keyboard and single-click or tap alternatives to dragging.

## Evidence to collect

Keep axe and keyboard browser checks in both themes where applicable. Add contrast
coverage for text and control boundaries. Record a full keyboard path through a
ten-case review, then repeat representative paths with VoiceOver and Safari, NVDA and
Firefox, zoom and touch. Record the tested build and the results per requirement.
