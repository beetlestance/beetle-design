# Comment export as built

Status: current. Part of [what is built](README.md). See [decision 021](../decisions/021-comment-export-copy-first.md)
(copy Markdown first; direct publishing later) and the
[retired plan](https://github.com/beetlestance/beetle-design/blob/e241ba6a5d5b4b3acfa2c155aa92e3b7d3dca025/docs/plans/active/comment-export.md).

A reviewer chooses open and reopened comments, previews one Markdown report of them and copies
or downloads it, then posts it through the pull request's or issue's own interface. The
installation writes nothing to any outside service and nothing in the review changes.

## Operations

Both are browser routes: they need a session, and the `POST` also needs CSRF and the exact
`Origin` ([security](security.md)). The push token is not accepted. Code:
`domain/comment-export.ts`, `domain/export-text.ts`, `domain/export-places.ts`,
`application/comment-export.ts`, `adapters/http/comment-export-routes.ts`.

- `GET /api/v1/projects/{p}/comment-export?revision=<id or latest>` answers
  `comment-export-response`: the project, the revision, `current` (comments made on that
  revision), `earlier` (made on any other) and `excluded` (fixed and resolved comments, never
  exported), and `people`, each author as `{ name, kind }` as Review names them, never an
  email. 400 `invalid_request` for a malformed project or revision; 404
  `revision_not_found`.
- `POST /api/v1/projects/{p}/comment-export` with `{ revision, comments: [id, …] }` (1 to 1,000
  different ids, `comment-export-request`) answers `comment-export-report`:
  `{ markdown, comments, cases, warnings: [{ tone, text }] }`. An id that is not an open or
  reopened comment of the project answers 400 `comments_not_exportable` naming up to three.

The review is read as `review.json` reads it (a stored version 1 is upgraded in memory) and
never written: its version and `ETag` stay as they were.

## Items

Each item has its comment id, case, shot, the revision it was made on (id and label), the
shot's skin and viewport labels, the pin, status (`open` or `reopened`), text, its author's
actor as `by` (`admin` for a comment stored without one) and three flags:

- `removedRevision`: the comment's revision is no longer one of the project's. Its label is
  the id's first 8 characters.
- `missingCapture`: the shot is not in the comment's revision under that case.
- `plainText`: the text has a URL, mention, issue number or image.

Skin and viewport labels come from the comment's revision's manifest, else the revision under
review, else `null`. Order: cases in the revision under review in section order (sections as
they first appear, then manifest order), then other cases by id; within a case, the review's
own order. Manifests are read once per revision that has an exportable comment, kept in a
cache bounded by shot count.

**Reference:** `BD-` and the first 10 hex digits of the SHA-256 of the comment id
(`exportReference` in `server.ts`). It depends on the id only, so it never changes; with 40
bits, two of a project's at most 50,000 comments share one with odds near 1 in 1,000.

## The report

```markdown
## Design review: <project>, revision <label>

2 comments, open and reopened, from revisions 1.1.0, 1.0.0.
The links open Beetle Design and need access to it.

### `inbox`

- **BD-0123456789** · Open · Light · Desktop · pin 10, 20 · by Ada Owner · [Open in Beetle Design](https://design.example.com/projects/app/review?revision=…&case=inbox&shot=light%3Ainbox-desktop&comment=c-…)

  > The comment text.
```

The "from revisions" part is left out when every comment was made on the revision under
review. Each item names its author after the pin (`by <name>`, escaped as plain text; `Owner`,
`Agent (push token)` or `Former account` as Review shows them). An item from another revision
adds `revision <label>` before the link (`(removed)` for a removed one). The report has no
time, so the same selection gives the same bytes whatever order the ids were sent in, while
the owner's name stays the same.

- **Links** use the installation's origin (`BEETLE_DESIGN_ORIGIN`) and Review's own link:
  `/projects/{p}/review?revision=<id>&case=<case>&shot=<shot>&comment=<id>`, the revision the
  comment was made on, opening on the comment (`comment=`, URL-encoded; [review](review.md)). A removed revision gets no link and the line "No link: the revision this
  comment was made on was removed."; a missing capture links the case without `shot` and
  says so in a line under the item.
- **Plain text** (`export-text.ts`): every line of the comment is quoted (`  > `), so no
  line can leave the quote; line ends become `\n`, other control characters are dropped.
  `\`, backticks, `*`, `_`, brackets, parentheses, `!`, `<`, `>`, `|`, `~`, `#`, `&` and
  `$` are escaped, and a `-`, `+`, `=` or `1.` that would start a block. URLs (`http://`,
  `https://`, `www.`), mentions (`@name`, `@org/team`) and issue numbers (`#12`, `GH-12`)
  become code spans; none of them may contain a backtick, so a span cannot be broken out of.
  Project names and labels are escaped the same way.
- **Warnings:** one per removed revision and per missing capture (`warn`), and one for every
  item kept as plain text (`info`), each naming the references.

## Review screen

`web/src/features/review/export`. **Export comments** sits at the foot of **All cases** with
"Open comments, every case" and the `e` key, which Review also takes anywhere (not while
typing, with a modifier, or while the guide or the dialog is open). The dialog
(`ExportDialog.tsx`, in the shared `components/Dialog.tsx`) is titled "Export comments" with
"<project> · revision <label>" under it.

- **Comments to export** (`ExportPick.tsx`): "Made on <label>, on screen", chosen at first,
  with "n of m" and **All** or **None**; **From earlier revisions** collapsed, "Not included
  unless you choose them: they were made on an older screenshot.", chosen only by hand. Items
  are grouped by case with the reference, status, author, text, "Skin · Viewport · pin x, y" (and
  the revision for earlier ones) and a warning line for a removed revision or a missing
  capture. The pane ends with "N fixed or resolved comments are never exported."
- **Preview** (`ExportPreview.tsx`): **Markdown** or **As a pull request shows it**, "What
  leaves Beetle Design: …", the warnings and the report. The second view is read back from
  the same Markdown (`RenderedReport.tsx`: headings, items, notes, quotes; escapes, code
  spans, bold and `http(s)` links), built as React elements, never HTML.
- **Foot:** "N comments in M cases", **Download .md** and **Copy Markdown**. Copy writes the
  report to the clipboard and says "Copied N comments. …"; when the browser refuses, an alert
  offers **Download .md**. Download saves `<project>-<label>-comments.md` (`text/markdown`,
  the label kept to letters, digits, `.`, `_` and `-`) and says so.
- **States:** reading the comments; none to export; nothing chosen ("Choose at least one
  comment to see the report."); the report being prepared (copy and download wait for it);
  the installation's refusal as an alert in the preview. Escape closes the dialog and focus
  returns to what opened it. The list is read each time the dialog opens; each change of
  the choice asks for its report (`data.ts`).

## Checks

`npx vitest run backend/test/comment-export.test.ts web/test/export.test.tsx`. The axe suite
opens the dialog on the sample (`review-export`, axe only: it has no screenshot baseline yet).
