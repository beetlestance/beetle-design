# Comment export

A reviewer chooses open and reopened comments, previews one Markdown report and copies or
downloads it (decision 021). Nothing in the review changes and nothing is sent elsewhere.
Code: `domain/comment-export.ts`, `export-text.ts`, `export-places.ts`,
`application/comment-export.ts`, `adapters/http/comment-export-routes.ts`; screen in
`web/src/features/review/export`.

## Operations

A session, or a token with **read**; a session's `POST` needs CSRF.

- `GET /api/v1/projects/{p}/comment-export?revision=<id|latest>` → `current` (made on that
  revision), `earlier`, `excluded` (fixed and resolved, never exported) and `people`.
- `POST` with `{ revision, comments: [id…] }` (1–1,000) → `{ markdown, comments, cases,
  warnings: [{ tone, text }] }`. A non-exportable id: 400 `comments_not_exportable`.

Items carry the comment's [history](review.md#history), listed in the report under its words (the
step, who took it and its text), and case, shot, revision id and label, skin and viewport labels (from the comment's
revision, else the one under review, else null), pin, status, text, `by`, and flags
`removedRevision`, `missingCapture`, `plainText`. Order: cases in section order of the revision
under review, then others by id. **Reference**: `BD-` plus the first 10 hex digits of the
SHA-256 of the comment id.

## The report

```markdown
## Design review: <project>, revision <label>

2 comments, open and reopened, from revisions 1.1.0, 1.0.0.
The links open Beetle Design and need access to it.

### `inbox`

- **BD-0123456789** · Open · Light · Desktop · pin 10, 20 · by Ada Owner · [Open in Beetle Design](https://…/projects/app/review?revision=…&case=inbox&shot=…&comment=c-…)

  > The comment text.
```

- No time in it: the same selection gives the same bytes.
- Links use `BEETLE_DESIGN_ORIGIN` and the comment's own revision; a removed revision gets no
  link, a missing capture links the case without `shot`; each says so under the item.
- Plain text (`export-text.ts`): every line quoted, control characters dropped, Markdown
  punctuation escaped; URLs, mentions and issue numbers become code spans that cannot contain a
  backtick. Project names and labels are escaped the same way.
- Warnings: one per removed revision and missing capture, one for plain-text items.

## Dialog

The **Export comments** icon beside × in the right panel's Comments tab, or `e`. `ExportDialog.tsx` (shared
`components/Dialog.tsx`): **Comments to export** (`ExportPick.tsx`; comments on the revision
on screen chosen at first, earlier ones collapsed and chosen only by hand; cases and versions by
name, as the screens list and the version menu say them), **Preview**
(`ExportPreview.tsx`: Markdown, or "As a pull request shows it" rendered by
`RenderedReport.tsx` as React elements, never HTML), and **Download .md**
(`<project>-<label>-comments.md`) or **Copy Markdown** (an alert offers download when the
clipboard is refused). The list is read when the dialog opens; each change of choice asks
for its report (`data.ts`). Escape returns focus to the opener.
