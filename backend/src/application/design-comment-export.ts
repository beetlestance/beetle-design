/* A design's side of comment export: its open and reopened comments, or those of one direction,
   read at one version. The design's and the screenshots' comments are never mixed. */
import { flatOf } from '@beetle-design/contracts/folders';
import type { DesignComment } from '@beetle-design/contracts';
import { exportable, type ExportItem, type ExportLinks } from '../domain/comment-export.js';
import { designCase, designPlaces, designSide, versionName, type DesignPlaces } from '../domain/design-export.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { caseRank, listOf, textsOfComment, type ExportSource, type SourceDeps } from './export-source.js';
import { findDirection, readFiles, type Place, type WorkspaceDeps } from './direction-files.js';

export interface DesignExportDeps extends WorkspaceDeps, SourceDeps {
  designReviews: DesignReviewStore;
}

/** More checkpoints than a design gathers; only their names are read. */
const versionsRead = 100_000;

type Waiting = DesignComment & { status: ExportItem['status'] };

interface Context {
  places: DesignPlaces;
  label: (version: string) => string;
  reference: (id: string) => string;
}

function itemOf(comment: Waiting, { places, label, reference }: Context): ExportItem {
  const { screen, state, look } = comment;
  return {
    id: comment.id,
    ref: reference(comment.id),
    case: designCase(comment),
    at: {
      ...(screen !== undefined && { screen, state }),
      skin: look.skin,
      viewport: look.viewport,
      profile: look.profile,
    },
    revision: { id: comment.version, label: label(comment.version) },
    skin: places.skins.get(look.skin) ?? look.skin,
    viewport: places.viewports.get(look.viewport) ?? look.viewport,
    status: comment.status,
    by: comment.by,
    text: comment.text,
    ...textsOfComment(comment),
    removedRevision: false,
    missingCapture: false,
  };
}

/** Each version's name. A direction's checkpoints have none, so they all go by the direction's. */
async function labelsOf(deps: DesignExportDeps, { project, direction }: Place) {
  if (direction !== undefined) {
    const found = await findDirection(deps, project, direction);
    const name = found.ok ? found.value.name : direction;
    return () => name;
  }
  const { versions } = await deps.designs.versions(project, versionsRead);
  const named = await deps.designs.named(project);
  const names = new Map(versions.map((v) => [v.id, versionName(v, named)]));
  return (version: string) => names.get(version) ?? version.slice(0, 8);
}

/** The comments that may be exported while reviewing a version (an id or `head`) of the place. */
export async function designExportSource(
  deps: DesignExportDeps,
  at: Place,
  { version, origin }: { version: string; origin: string },
): Promise<Outcome<ExportSource>> {
  const project = await deps.designs.design(at.project);
  if (!project) return fail(404, 'project_not_found', 'No such design.');
  const read = await readFiles(deps, at, version);
  if (!read.ok) return read;
  const { comments } = await deps.designReviews.read(at.project, at.direction);
  const waiting = comments.filter((c): c is Waiting => exportable(c.status));
  const context: Context = {
    places: designPlaces(flatOf(new Map(read.value.files.map((f) => [f.path, f.text])))),
    label: await labelsOf(deps, at),
    reference: deps.reference,
  };
  const byCase = caseRank(context.places.caseOrder);
  // A stable sort: within a case, comments keep the review's own order.
  const ordered = waiting.map((c) => itemOf(c, context)).sort((a, b) => byCase(a.case, b.case));
  const links: ExportLinks = { origin, project: at.project };
  const side = designSide(links, at.direction);
  const viewed = read.value.version.id;
  const asked = { project, revision: { id: viewed, label: context.label(viewed) } };
  const list = await listOf(deps, ordered, { ...asked, side, excluded: comments.length - waiting.length });
  return { ok: true, value: { list, ordered, side } };
}
