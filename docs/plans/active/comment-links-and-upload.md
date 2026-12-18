# Comment links and Playwright upload

Status: active, approved 18 December 2026 with its prototype states (`links-*`, `upload-*`,
now in the [design reference](../../design/README.md)). Choices kept from the prototype: the
status line sits above the dock; an opened comment has a neutral inset outline; the pin's pulse
ring is in the pin's colour; the import fields stay editable after **Check** (a change needs a
new check before **Import**).

## Outcome

- A reviewer can copy a link to one comment and send it anywhere; opening it shows that
  comment, and an exported report's comments link to themselves.
- The owner can drop a zipped Playwright output folder on Home, see what it will import, and
  publish it, without a push token or CI.

## Comment links

- **Link.** Review's existing link plus `comment=<id>`:
  `/projects/<p>/review?revision=<r>&case=<c>&shot=<s>&comment=<id>`. The id is URL-encoded;
  ids are `c-<uuid>` or whatever an agent wrote.
- **Copy link.** Each comment in the panel gets a quiet link-icon button (tooltip "Copy link").
  It writes the link to the clipboard and Review's status line says "Link copied.". Where the
  clipboard is refused, the status line shows the link in a read-only field, selected.
- **Opening.** The case and shot open as today, the comments panel opens, the comment scrolls
  into view, takes focus and is outlined (neutral, decision 012); its pin shows one pulse ring
  (none with reduced motion). Fixed and resolved comments open the same way. Viewers get the
  same, read only.
- **Unknown comment.** The case opens normally and the status line says "That comment is not
  in this review; it may have been removed." A missing case or shot keeps today's cards.
- **Export.** Each item's "Open in Beetle Design" link gains `comment=<id>`; the `BD-`
  reference stays plain text. The design reference's deviation "Export links have no
  `comment=`" is removed. The report stays byte-stable for the same selection.

## Playwright upload on Home

- **One button.** **Upload a bundle** becomes **Upload screenshots**: a Beetle Design bundle or
  a zipped Playwright output folder. The page reads the zip's central directory only:
  `manifest.json` → the existing bundle upload; `report.json`, `results.json` or
  `*-snapshots/` → the Playwright path; neither → refused with that sentence, nothing sent.
- **Ask first.** A dialog takes the project id (prefilled from the file name, the import's id
  rules) and the revision label (prefilled `import-<UTC time>`), then **Check**.
- **Check once, send once.** Check sends the archive with `dryRun=true&keep=true`. The
  installation answers the dry run's counts and notes plus a `staged` id, and keeps the
  unpacked folder (owner-only, single-use, 15 minutes, swept at start like other staging).
  **Import** then calls `POST /api/v1/imports/staged/{id}`, which publishes without the
  archive being sent again: a 70 MB run over a slow link is uploaded once. An expired or
  used id answers 410 and the dialog says to check again.
- **Progress and result.** Publishing shows the existing Home upload row (checking N of M
  images), then the project with its revision, as a bundle upload does. A refusal keeps the
  dialog open with the sentence; nothing is half-published.
- **Access.** Owner only, like `POST /imports/{format}` today; a Viewer never sees the button.

## Contracts and API

- `import-response`: optional `staged: { id, expiresAt }` when `keep=true`.
- New operation `POST /api/v1/imports/staged/{id}` (owner): 202 with the upload, as an import;
  404 unknown, 410 expired or used, 409 while another import unpacks.
- No database migration: staged imports live in `staging/` and expire.

## Tests and evidence

- Unit: link parsing and building, unknown comment, Copy link with and without clipboard,
  export links, zip sniffing, dialog states, staged expiry and single use, refusal sentences.
- Browser checks (both themes, axe): comments panel with Copy link, a comment link opened,
  the upload dialog's three states. Visual baselines updated in the same pull request.
- Reference: the approved `links-*` and `upload-*` screenshots join `docs/design/reference`.
- Docs: review guide (sharing a comment), import guide (from Home), API reference, imports
  system doc.

## Order

1. Comment links (web only, plus the export link): one pull request.
2. Staged imports in the backend and contracts, then the Home dialog: one pull request.
3. Release.
