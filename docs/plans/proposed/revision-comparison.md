# D1 revision comparison

Status: proposed, 15 December 2026; reworked 16 December 2026. The D1 prototype
(`prototypes/d1/compare.html`, option C) shows this layout; options A (a separate Compare
screen) and B (a floating change list in Review) were set aside.

## Outcome

After a new screenshot bundle arrives, a reviewer reviews what changed since an earlier
revision of the same project, in Review, and sees the changes at a glance in Matrix. There
is no separate Compare screen: judging a new revision and reviewing its changes are one job.
A shared link opens the same pair even after more revisions arrive.

## Why no Compare screen

Review answers "is this revision right?", case by case, with comments and decisions.
Comparison answers "what changed since then?". After a new bundle they are the same job,
so a second screen would split one workflow, need a hop back to Review to comment, and
duplicate Review's case list. The parts comparison needs already exist: Review's case list
has orders, its dock has a Comparison control, and Matrix has a filter card.

## Reviewer flow

1. **Review, a new order.** The case list gets **Changes since `<revision>`** beside Review
   order and Sections. It lists changed, added, removed and ambiguous captures in that
   order, with counts at the top; unchanged captures are hidden, counted, and can be shown.
   Within each group, the target's section and case order; baseline-only cases in baseline order.
2. **Review, a new comparison mode.** The dock's **Comparison** control (`b`) gets
   **Previous revision** beside With board, Alone and Both skins. The stage shows Before and
   After at a common scale, each with its own dimensions. After is always the revision under
   review; the Before picker sits with the control and defaults to the previous published
   revision. When there is only one revision, the order and the mode are disabled with the reason.
3. **Comments and decisions** stay where they are and act on the revision under review. A
   removed capture is listed as Removed with Before only; commenting and deciding are off for
   it, with the reason. An added capture explains the missing Before.
4. **Matrix, a new filter.** **Changed since `<revision>`** in the filter card highlights
   changed and added cells, dims unchanged ones and counts removed ones. A cell opens Review in
   Previous revision mode on that capture.
5. The selection (the baseline revision, the capture, the order and the mode) is kept in the
   link, like Review's other choices.

Rules from the prototype:

- The baseline is one setting for the project view, shared by Review and Matrix and kept
  in the link; either place can change it.
- Choosing the Changes order turns on Previous revision; the mode can also be used with
  the other two orders.
- In the Changes order the list, the position (`1 of 16`) and `j` / `k` step through
  captures (case, skin and viewport), not cases.
- A removed capture offers **Open previous capture**, which opens Review on the baseline
  revision by its id, as any revision link does.
- Open point: the case list floats over the stage (decision 012) and hides part of After
  while it is open. Either it closes once a capture is picked, or it docks beside the stage
  in this mode only.

## Matching and change counts

- Match captures by case ID, variant, skin ID and viewport ID. The default variant
  is the empty string. Match on IDs even when labels, filenames or screenshot
  IDs change. Treat a renamed case or slot as a removal and an addition.
- For an unambiguous pair, equal SHA-256 means unchanged and unequal SHA-256 means
  changed. The first version compares image bytes. Encoding-only changes can therefore
  appear in the changed group. Show dimensions when they differ.
- If either revision has multiple captures in a slot, pair equal screenshot IDs first.
  When exactly one capture remains on each side, compare those. Display other
  unresolved captures as ambiguous and let the reviewer open either source revision.
  Keep ambiguous captures visible in their own count.
- Counts describe captured screenshots. Missing expected captures, scan results,
  findings, design boards and review state remain available in their existing views.
  Changing only that metadata does not produce a changed screenshot.

## Contracts and links

- Add a session-protected, project-scoped revision list with bounded pages, newest
  first, ordered by arrival time and ID. Return each revision's ID, label and arrival
  time. Exactly identify revisions with duplicate labels by time and abbreviated ID.
- Reuse the revision and blob APIs. Resolve the initial selection to immutable revision
  IDs and write both IDs to the URL. Preserve those IDs across refresh, back and forward
  navigation, and new uploads. Preserve the selected capture and filters in the link.
- Handle an unknown revision, a revision from another project, a failed fetch, an empty
  result, or an image that fails to load. Keep enough context for the reviewer to retry
  or select another revision. Keep `review.json` and existing project data as they are.
- Build the comparison index once per pair and update filters from that index. Window
  results using the existing viewer approach so a 20,000-shot revision does not produce
  20,000 live rows or image requests.

## Acceptance

- A synthetic pair covers unchanged captures, changed bytes and dimensions, additions,
  removals, a metadata-only change, missing slots, renamed labels and ambiguous matches.
  Counts and order are deterministic, and swapping the pair reverses added and removed.
- With two projects and overlapping labels, the revision picker only exposes the
  current project's revisions. Deep links reopen the exact pair and selected capture
  after a newer upload. A malformed or inaccessible link has a recovery path.
- From the keyboard alone a reviewer picks the baseline, steps through the changes in
  Review's case list, switches the comparison mode and comments or decides. Status is conveyed in text.
  Include both themes in axe coverage and prototype the narrow layout.
- Measure two revisions with 20,000 captures each. Record time to results, live DOM
  rows and image requests during navigation. Agree on the timing budget after measuring
  the prototype. Verify full-image requests are limited to the pair under inspection.

## Review decisions

- Approve this layout (prototype option C), or ask for changes.
- An image overlay is not in the first increment: it is noisy when content shifts.
- An ambiguous slot whose candidate has the same SHA-256 as the Before capture is paired
  with it; the slot is then unchanged, not ambiguous.
- The [comment export plan](../active/comment-export.md) is approved: copy Markdown first.
