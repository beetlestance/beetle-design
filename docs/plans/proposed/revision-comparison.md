# D1 revision comparison

Status: proposed, 15 December 2026.

## Outcome

After a new screenshot bundle arrives, a reviewer can compare it with an earlier
revision of the same project, see changed captures first, and open the target
screenshot to continue reviewing. A shared comparison link opens the same pair even
after more revisions arrive.

## Reviewer flow

1. Open **Compare revisions** from the project viewer. Start with the revision on
   screen as the target and its previous published revision as the baseline.
   Both sides can be changed. When there is only one revision, explain that a second
   bundle is needed.
2. Show revision labels and arrival times on both sides. Keep counts and filters for
   changed, added, removed and unchanged captures. Default to changed, added and removed,
   in that order, with the target's section and case order within each group. Place
   baseline-only cases in baseline order. Let the reviewer include unchanged captures.
3. Open a capture to see **Before** and **After** at a common scale, with each image's
   own dimensions. For an addition or removal, explain the missing side. Use thumbnails
   in the results and load full images only for the active comparison.
4. **Open in Review** opens the exact target revision and capture for comments and
   decisions. For a removal, offer **Open previous capture** pinned to the baseline.
   The comparison itself is read-only and keeps its selection in the shareable link.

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
- From the keyboard alone a reviewer selects both revisions, filters and inspects
  changes, and opens the exact capture in Review. Status is conveyed in text.
  Include both themes in axe coverage and prototype the narrow layout.
- Measure two revisions with 20,000 captures each. Record time to results, live DOM
  rows and image requests during navigation. Agree on the timing budget after measuring
  the prototype. Verify full-image requests are limited to the pair under inspection.

## Review decisions

- Choose a dedicated **Compare** view with a persistent change list or a comparison
  mode inside **Review** with a floating change list. The prototype shows both options,
  including the narrow layout and one-sided captures.
- Confirm whether an optional image overlay or synchronized scrolling belongs in the
  first increment. The side-by-side pair is enough for the proposed first pass.
- Review the [comment export plan](comment-export.md) for D1 destination and permission choices.
