# D1 revision comparison

Status: proposed, 15 December 2026; reworked 16 December 2026. The approved prototype
(`prototypes/viewer`, the Comparison states) shows this layout, drawn in the design
reference's look ([decision 023](../../decisions/023-approved-prototype-is-the-reference.md));
a separate Compare screen and a floating change list were set aside.

## Outcome

After a new screenshot bundle arrives, a reviewer reviews what changed since an earlier
revision of the same project, in Review, and sees the changes at a glance in Matrix. There
is no separate Compare screen: judging a new revision and reviewing its changes are one job.
A shared link opens the same pair even after more revisions arrive.

## Why no Compare screen

Review answers "is this revision right?", case by case, with comments and decisions.
Comparison answers "what changed since then?". After a new bundle they are the same job,
so a second screen would split one workflow and need a hop back to Review to comment.
Matrix already shows every case at once, so it is where changes are found; Review shows
one capture beside its earlier self. Neither needs a list of its own for changes.

## Reviewer flow

1. **The path picks the Before.** Beside the revision in the path, a **Compare with**
   picker lists the project's earlier revisions, newest first, with their dates; closed it
   reads `vs a1b2c3d`. Choosing one compares the revision under review with it; **Stop
   comparing** clears it. It defaults to off. With one revision it reads "Only revision" and
   is disabled.
2. **Matrix finds the changes.** **Changed since `<revision>`** in the filter panel is a
   filter, like Problems only: it keeps the cases with a change, rings changed and added
   cells, dims unchanged cells in those rows and lists removed captures as outlined rows at
   the end. The rebuilt prototype showed that highlighting alone leaves the changes spread
   over every case. Its counts (changed, added, removed, ambiguous) lead the counts row
   while it is on. Turning it on with no Before picks the previous revision. A cell opens
   Review on that capture.
3. **Review shows the pair.** While comparing, the stage shows Before and After at a common
   scale, each with its own dimensions, under a line that names the capture's status
   (changed, unchanged, added, removed, ambiguous). After is always the revision under
   review. The dock, the case list and its orders stay as they are today, and `j` / `k`
   step through cases as before.
4. **Comments and decisions** stay where they are and act on the revision under review. A
   removed capture shows Before only; commenting and deciding are off for it, with the
   reason, and **Open previous capture** opens Review on the older revision by its id. An
   added capture explains the missing Before.
5. The Before revision and the capture are kept in the link, like Review's other choices.

Rules from the prototype:

- The Before revision is one setting for the project view, shared by Review and Matrix,
  and chosen in one place: the path.
- The dock's Comparison control is unchanged. While comparing, none of its choices is
  pressed; picking With board, Alone or Both skins stops comparing.
- No new shortcut: `c` is Request changes. The picker is reached with Tab from the path.
- The revision under review is the project's hover label, so the path holds home,
  project, picker and case without truncating at 1440 px.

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
- From the keyboard alone a reviewer picks the Before revision in the path, filters Matrix
  to the changes, opens one in Review and comments or decides. Status is conveyed in text.
  Include both themes in axe coverage and prototype the narrow layout.
- Measure two revisions with 20,000 captures each. Record time to results, live DOM
  rows and image requests during navigation. Agree on the timing budget after measuring
  the prototype. Verify full-image requests are limited to the pair under inspection.

## Review decisions

- Approve this layout (prototype option C, Before picker in the path), or ask for changes.
- The counts row: when the change counts lead it, the bundle counts that do not fit wrap
  to a second line rather than being cut off.
- An image overlay is not in the first increment: it is noisy when content shifts.
- An ambiguous slot whose candidate has the same SHA-256 as the Before capture is paired
  with it; the slot is then unchanged, not ambiguous.
- The [comment export plan](../active/comment-export.md) is approved: copy Markdown first.
