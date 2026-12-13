# Viewer accessibility

Status: proposed, 13 December 2026. Part of phase D0 ([viewer plan](../active/viewer.md)).
Built with the viewer, not retrofitted onto the prototype: the prototype is throwaway.

## Outcome

A reviewer who uses only a keyboard, a screen reader, magnification or a touch screen can
review a whole revision: open each case, compare it with its board, comment, request
changes, approve and export `review.json`. The viewer meets WCAG 2.2 level AA for its own
interface. The screenshots under review are the product's content and are not changed.

## The vision this must keep

These are the reasons for the current design (the [viewer plan](../active/viewer.md) and
[decision 012](../../decisions/012-neutral-viewer-chrome.md)). Accessibility work fits
inside them; where a requirement conflicts with one, raise it rather than drop either.

- The screenshot gets the screen. No bars; four floating layers in Review (path, screens,
  review loop, view dock); panels float over the screenshot and never resize it.
- The chrome is achromatic. Colour is for status and pins only, never for the interface.
- Icon-first controls, each with a hover label and its key; a first-use guide instead of
  permanent labels.
- Reviewing is fast from the keyboard: single keys for every frequent action.

## Requirements

### Seeing

- Text contrast at least 4.5:1, and 3:1 for icons, control boundaries and focus rings
  (WCAG 1.4.3, 1.4.11), in both themes and on every surround. Measured on the prototype's
  tokens, the muted text fails today: 3.6:1 on dark floating layers, 3.45:1 on light ones,
  3.14:1 on the light page. Body text passes (6.3:1 dark, 7.8:1 light). Raise the muted
  grey; do not add a hue.
- Status never by colour alone (1.4.1): review marks, badges, comment states and pins carry
  a shape or text as well as a colour. The current dot-only marks need a second cue.
- The interface works at 200% zoom and at 320 CSS px wide (1.4.4, 1.4.10). Floating pills
  may wrap or move into a menu; nothing is cut off.
- A **Show labels** setting puts text beside every icon button, for reviewers who do not
  use hover. It is remembered.

### Keyboard

- Every action has a keyboard path, in a sensible order: path, screens, review loop,
  screenshot, dock, then any open panel (2.1.1, 2.4.3).
- Focus is always visible and never hidden under a floating layer (2.4.7, 2.4.11). When a
  panel opens, focus moves into it; when it closes, focus returns to the control that
  opened it. Dialogs (case details, comment popover, guide) trap focus while open.
- Tabs follow the tabs pattern (arrow keys move, Tab leaves); the dock is a toolbar with
  one tab stop and arrow keys inside it.
- Single-character shortcuts can be turned off or remapped (2.1.4). They never fire while
  typing.
- Pinning a comment by clicking needs a keyboard alternative: move a crosshair with the
  arrow keys over the screenshot and press Enter.
- The swipe handle works by keyboard (it does) and by a single click or tap, not only by
  dragging (2.5.7).

### Pointer and touch

- Targets at least 24 × 24 CSS px (2.5.8); the prototype's 30–36 px controls pass, the
  18 px surround swatches do not.
- Hover labels can be dismissed with Escape, stay while the pointer moves onto them, and
  never cover the control (1.4.13). On touch screens, where there is no hover, a long press
  shows the label, and **Show labels** is offered in the first-use guide.
- The auto-hiding dock never hides on touch screens and never hides while it has focus.

### Screen readers

- Every icon button has an accessible name that matches its hover label; toggles expose
  their state (`aria-pressed`, `aria-expanded`).
- A polite live region announces what changed without moving focus: "Case 4 of 40,
  upgrade-settings-draining, 1 known issue", "Approved. Case 5 of 40", "Comment pinned".
- The screenshot has alternative text from the case: case name, skin, viewport and
  revision. Findings boxes and pins are listed as text in the comments panel in the same
  order as their numbers.
- Landmarks: the path and screens as navigation, the canvas as main, the comments panel as
  complementary.

### Motion

- With reduced motion set, the dock, panels and guide spotlight appear without sliding or
  fading (2.3.3), and the dock stays pinned.

## Checks

- Automated: axe-core on every screen and open state, in both themes, in CI. No serious or
  critical findings.
- Contrast: a token test that computes every text and boundary pair against the AA ratios.
- Manual, once per release: keyboard-only review of ten cases; VoiceOver with Safari and
  NVDA with Firefox through the same ten; 200% zoom; a touch tablet.

## Prompt for the implementing agent

> Build accessibility into the Beetle Design viewer as you implement it, from
> `docs/plans/proposed/viewer-accessibility.md`. Read the [viewer plan](../active/viewer.md)
> and [decision 012](../../decisions/012-neutral-viewer-chrome.md) first. Use
> `prototypes/viewer/` only to see the intended layout and behaviour; do not copy its code.
> Keep the vision: the screenshot gets the screen, four floating layers in Review, no hue in
> the chrome, icon-first controls with hover labels, single-key shortcuts. Meet WCAG 2.2 AA
> for the viewer's own interface, including the specific requirements in the plan (muted
> text contrast, status not by colour alone, Show labels, focus never under a floating layer,
> remappable shortcuts, keyboard pinning, a live region for case changes and decisions).
> When a requirement and the vision conflict, stop and describe both options with a
> screenshot instead of choosing. Add axe-core and the contrast token test to CI. Report
> which requirements are met, which are not, and the evidence for each.

## Open questions

- Should **Show labels** be on by default for the first week of a new reviewer, then
  offered to turn off?
- Which shortcut set replaces single keys when they are turned off: modifier chords, or
  only the visible controls?
