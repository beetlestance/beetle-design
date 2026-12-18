# Viewer accessibility follow-ups

Status: active, approved 18 December 2026 with its prototype states (`a11y-*`, now in the
[design reference](../../design/README.md)). Build the four follow-ups in order: Show labels,
shortcut settings, keyboard pinning, then verification. The first three are built (see [the
system docs](../../system/README.md)). Verification is out of scope: tests and automated
checks were removed in December 2026, and the defects below stay open.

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
- Verification (follow-up 4): out of scope. Tests and every check except formatting and
  linting were removed in December 2026; the earlier results are a historical record in
  [evidence](../../evidence/2026-12-18-accessibility-verification.md).
- Fixed by verification: no announcement when another case opened; a comment's text not read
  with it; Escape on All cases or the case details losing focus; hover labels that vanished
  when the pointer moved onto them; a tap on the hidden dock pressing a control nobody could
  see; the screenshot's and finding marks' focus rings invisible in the light theme.
- Open: Review and Matrix have no narrow layout
  (below 760 px the screens, theme and Help controls are hidden, the dock is wider than the
  window and the panels cover the review loop), so 200% zoom and 320 px reflow fail there; at
  320 px Home cuts off the theme switch; Export comments' footer buttons cover its format choices at 640 × 400.
  Text fields are drawn with the neutral ring (about 1.2:1); a 3:1 boundary changes the approved
  chrome and needs a design decision first.
- If a future comparison uses a swipe handle, provide keyboard and single-click or tap
  alternatives to dragging.
