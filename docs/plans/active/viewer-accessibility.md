# Viewer accessibility follow-ups

Status: active, approved 18 December 2026 with its prototype states (`a11y-*`, now in the
[design reference](../../design/README.md)). Build the four follow-ups in order: Show labels,
shortcut settings, keyboard pinning, then verification. Show labels and shortcut settings are
built (see [the system docs](../../system/README.md) and
[browser checks](../../system/browser-checks.md)), and so is keyboard pinning; verification
remains.

## Approved decisions

- The **?** button opens a small Help menu: Guide, Keyboard shortcuts and a **Show labels**
  switch. The `?` key still opens the guide.
- With single-key shortcuts off, the alternatives are Alt+Shift+key (Option+Shift on a Mac);
  Ctrl and Cmd combinations clash with browser commands.
- Keyboard pinning starts from a **Place pin** button in the comment box, not a key sequence.
- `r` keeps its meaning in the app (request changes).

## Outcome

A reviewer can open and review every case, compare references, pin comments and make
decisions with a keyboard, a screen reader, magnification or touch. Keep the screenshot
clear of permanent controls, use neutral chrome, and keep shortcuts available to
reviewers who rely on them. See [decision 012](../../decisions/012-neutral-viewer-chrome.md).

## Follow-ups

- Built: a persistent **Show labels** setting in the Help menu; the first-use guide's screens
  step names it in one sentence.
- Built: single-character shortcuts can be turned off or remapped to free letters, stay
  inactive while typing, and with single keys off work as Alt+Shift+key by `event.code`.
- Built: keyboard placement for a pinned comment. **Place pin** in the comment box shows a
  movable point (arrows, Shift+arrows further); Enter confirms and Escape returns to the box.
  The keyboard comment action still opens an unpinned composer.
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
