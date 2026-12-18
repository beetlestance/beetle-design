# Viewer accessibility follow-ups

Status: active, approved 18 December 2026 with its prototype states (`a11y-*`, now in the
[design reference](../../design/README.md)). Build the four follow-ups in order: Show labels,
shortcut settings, keyboard pinning, then verification. The first three are built (see [the
system docs](../../system/README.md) and [browser checks](../../system/browser-checks.md));
verification is automated as far as a machine can judge, with the defects below left open and
two manual passes left (see Verification).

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
- Verification (follow-up 4). Automated in the browser checks (`checks/verify-*.spec.ts`, both
  themes where colour matters): focus visible at 3:1 and not covered at every Tab stop, over the
  screenshot and around the panels; dialogs keep Tab off the page behind; panels give focus
  back; the dock that hides itself shows while focused, and on touch shows on the first tap;
  status in words as well as colour; names and states; the screenshot's text alternative; text
  for pins and findings; announcements for a case opened and a decision saved; hover labels
  dismissed, hovered and kept; 24 × 24 targets; 200% zoom (640 × 400) and reflow at 320 px;
  reduced motion; text field boundaries. Screen readers: `screen-readers.yml` runs four paths
  with VoiceOver and Safari's engine on macOS and NVDA with Firefox on Windows (Guidepup),
  asserting on what is said. Results per requirement:
  [evidence](../../evidence/2026-12-18-accessibility-verification.md).
- Fixed by verification: no announcement when another case opened; a comment's text not read
  with it; Escape on All cases or the case details losing focus; hover labels that vanished
  when the pointer moved onto them; a tap on the hidden dock pressing a control nobody could
  see; the screenshot's and finding marks' focus rings invisible in the light theme.
- Open, expected to fail in the checks until fixed: Review and Matrix have no narrow layout
  (below 760 px the screens, theme and Help controls are hidden, the dock is wider than the
  window and the panels cover the review loop), so 200% zoom and 320 px reflow fail there; at
  320 px Home cuts off the theme switch; Export comments' footer buttons cover its format choices at 640 × 400.
  Text fields are drawn with the neutral ring (about 1.2:1); a 3:1 boundary changes the approved
  chrome and needs a design decision first.
- Stays manual: a person's judgement that the paths are usable (not only that the right words
  are said), with the screen reader's own keys (browse mode, VoiceOver commands), which the
  automated runs do not press; and a physical touch device, which emulation stands in for.
- If a future comparison uses a swipe handle, provide keyboard and single-click or tap
  alternatives to dragging.

## Evidence to collect

Keep axe and keyboard browser checks in both themes where applicable. Add contrast
coverage for text and control boundaries. Record a full keyboard path through a
ten-case review, then repeat representative paths with VoiceOver and Safari, NVDA and
Firefox, zoom and touch. Record the tested build and the results per requirement.
