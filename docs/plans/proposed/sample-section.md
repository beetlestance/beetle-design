# The sample in its own section on Home

Status: proposed, 18 December 2026. Prototype states `sample-section`, `sample-section-only`
and `sample-section-viewer` (both themes) in the approved prototype
([decision 023](../../decisions/023-approved-prototype-is-the-reference.md)); on approval
their screenshots join the [design reference](../../design/README.md).

## Outcome

The shipped sample stops sharing a namespace with the owner's projects. It lives in an
**Examples** section on Home, below Projects, under an id no push can name, so a project
called `sample` is an ordinary project and nobody has to reserve a name. Today a push to
project `sample` lands on the sample, and the next start installs the shipped sample again
as a new revision of that project ([system](../../system/README.md),
[evidence](../../evidence/2026-12-18-external-services-together.md)).

## Design

- **Name: Examples.** It says what the row is (a worked bundle to open and learn from)
  and leaves room for more than one. Considered: *Sample* (reads as a single row, and
  "sample" is the very word that collides today), *Demo* (sounds like marketing or fake
  data), *Guides* (clashes with the user guide behind **Docs**).
- **Placement.** Under Projects, a section headed **Examples** with its count and one
  line: "Shipped with Beetle Design, to learn the viewer. Not one of your projects:
  pushes never land here, and once removed it does not come back." The row is the
  ordinary project row (thumbnails, name, revision, review progress, **Remove**). The
  Projects count leaves examples out.
- **Fresh installation.** The first-run heading and two cards (**Push from your
  screenshot run**, **Upload screenshots**), then Examples below. The **Try the sample**
  card goes from first run and from **Add project**: the sample is not a way to add a
  project, and the section already offers it.
- **Viewers see Examples**, read only, without **Remove**: Viewers open every project
  ([security](../../system/security.md#viewers)), and the sample teaches the viewer to
  someone opening a shared link for the first time. Once the owner removes it, it is gone
  for everyone.
- **Removal keeps today's semantics.** The owner removes the example like a project; the
  marker `data/backend/sample-installed` keeps startup from installing it again. The
  dialog keeps "setup does not add the sample back".
- **Namespace: a reserved id outside the push pattern.** The example's id is `_sample`.
  Pushes and imports take ids matching `^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$` (upload
  request schema, `projectIdPattern`), and product-name ids are `[a-z0-9-]` only, so no
  push can produce or target a leading underscore. Ids with a leading `_` belong to the
  installation. Considered: a `kind` column (a schema migration, and the id still
  collides because `projects.id` is the key) and a separate `/examples/<id>` URL space
  (every project route and agent path duplicated). Only the id changes; every screen,
  route and agent path stays the same shape.
- **Old links.** `/projects/sample/...` (a comment link copied before the move) answers
  "unknown project" once the sample has moved. When that id is unknown and `_sample`
  exists, the not-found page links to the example. The API does not alias `sample`: it
  may become the owner's project.

## Contracts and API

- Read routes (`GET`, `DELETE` and review writes on `/api/v1/projects/{project}/...`)
  accept `^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$`. The upload request schema and import
  option keep today's pattern, so a push to `_sample` is refused as an invalid project id.
- `ProjectsResponse` is unchanged: `_sample` is listed like any project, and the web
  splits the list by the leading underscore. No new field, so agents that validate the
  list strictly keep working. `review.json` paths stay
  `/api/v1/projects/{project}/revisions/{revision}/review.json`, with `_sample` as the id.
- `sampleProjectId` becomes `_sample` in `install-sample.ts` and `SampleWay.tsx`.
  `BEETLE_DESIGN_SAMPLE`, `BEETLE_DESIGN_SAMPLE_DIR` and the marker keep their names.

## Migration of existing installations

No schema migration: the schema stays at version 10 on SQLite and PostgreSQL. One data
move runs in the startup sample step, before the install, once (recorded by a second
marker, `data/backend/sample-moved`; with `BEETLE_DESIGN_SAMPLE=off` it moves but installs
nothing). It reads the
manifest of each revision of project `sample`; a revision is shipped when its manifest's
`product.generator` is `beetle-design sample`.

| Project `sample` today | What the step does |
| --- | --- |
| Absent, marker set (the owner removed it) | Nothing; the example stays removed |
| Absent, no marker | Nothing; the install puts the example at `_sample` |
| Every revision shipped | Renames the project to `_sample` in one transaction: `projects`, `revisions.project_id`, `reviews.project_id`, `uploads.project`. Comments and decisions go with it |
| Some revisions the owner's, some shipped | Leaves `sample` as the owner's project, with its whole history, then installs the example at `_sample` (the sample was there when they pushed, so it was never removed) |
| Only the owner's revisions, marker set | Leaves `sample` alone; the sample was removed before the push, so it stays removed |

A move that fails rolls back, warns like a refused sample and is tried at the next start.
`moveProject(from, to)` is a new project-store method in both adapters; it refuses when
`to` exists. The changelog names the new id for anyone who bookmarked `/projects/sample`.

## Tests

- Unit: the move table above, each row on SQLite and PostgreSQL (the external-services
  harness); a refused or failed move leaves both ids as they were; the move runs once.
- Unit: a push or import to `_sample` is refused; read and remove routes accept it;
  `projectIdFrom` never yields a leading underscore.
- Regression for the backlog row: after a push to `sample`, a restart adds no revision
  to `sample` and leaves `_sample` current.
- Web: Home splits Projects and Examples, the count leaves examples out, first run shows
  two cards and Examples, a Viewer's Examples row has no **Remove**, `/projects/sample`
  on a moved installation links to the example.
- Browser checks: `review` and the comment-link screens open `/projects/_sample/...`.
  `tools/sample/push-next.sh` can no longer push into the example; the browser stack
  restarts the backend with `BEETLE_DESIGN_SAMPLE_DIR` on the `--next` build instead,
  which installs `sample-2` as its latest through the existing "not current" rule.
  Screenshots for Home and first run change with the approved states, in both themes.

## Order

1. Read-route pattern, `moveProject` in both stores, the startup move step and marker,
   with their tests.
2. Switch `sampleProjectId` to `_sample` and the browser stack's second revision.
3. Home: the Examples section, first run and **Add project** without **Try the sample**,
   the Viewer's row, the moved-link page; reference screenshots in the same pull request.
4. System docs, changelog, and retire the backlog row.

## Open questions

- Keep the id `_sample`, or `_example` to match the heading? The internal name (marker,
  environment variables, `tools/sample`) stays "sample" either way.
- Drop **Try the sample** from first run, as proposed, or keep it as a third card above
  the section?
- Should a Viewer see Examples after all, or only the owner?
