# contracts

JSON Schema 2020-12 is the source of every wire and file shape.

- Inputs: `schemas/*.schema.json`, `operations.json` (the HTTP operations list).
- Outputs: `src/generated/<name>.ts`, each schema as a const, its TypeScript type and
  `check<Name>()`; `<name>.validator.js`, Ajv standalone code, so nothing compiles code at run
  time (the page's CSP forbids eval). `src/index.ts` re-exports them with `operations` and
  `src/batch.ts` (the batch body encoder and send planner) and `src/expected.ts` (the skins a
  case expects, shared by the installation's counts and the page).
- `src/content-*.ts`: what a design's content fields are (`x-kind`, else guessed), which are
  optional or count a list, and the notes for the builder. Pure; the page and the server share it.
- `src/leads.ts` (subpath `leads`): what of a design's markup only says where a press leads, left out
  by the installation and the page before versions are compared.
- `src/tokens-css.ts` (subpath `tokens-css`) writes a design's tokens as CSS, for the frame, the handoff and the file an app takes (whose bytes never change);
  `src/fingerprint.ts` is a content field's schema without its prose.
- `src/component-css.ts` writes a component's `<style>` as the file an app takes, and `src/scoped-selector.ts`
  (subpath `scoped-selector`) narrows its selectors, as the frame does. Both fix that file's bytes: see their headers.
- One schema holds another with `{ "$ref": "<name>.schema.json" }` and nothing beside it: the generator writes the
  other out in its place, with its `$defs`, so change a shape in its own file only.
- Effects: `npm run generate:contracts` rewrites `src/generated/`; nothing else writes.
- `review-file` is `review.json` version 2; revisions are installation ids (32 hex), except
  that a resolution's may be written as a label (the installation stores the id). Fields
  the installation stamps (`at`, `by`, `decidedAt`, `decidedBy`, `decidedOn`) are optional so
  writers may leave them out.
- Limits: the bundle manifest carries the viewer limits (20,000 shots and cases, 100,000
  findings and scans, 16,384 px, relative paths only).
- Failure: `npm run generate:contracts` fails on an operation or a `$ref` naming a missing
  schema, a schema that holds itself, and two different `$defs` of one name.
