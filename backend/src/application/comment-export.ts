/* Comment export (decision 021): the comments a reviewer may export while reviewing one revision
   of the screenshots, or one version of the design (design-comment-export.ts), and the Markdown
   report of a selection. Both read the review and write nothing, so it stays as it is. */
import {
  exportable,
  exportReport,
  maxExported,
  screenshotSide,
  type ExportItem,
  type ExportList,
  type ExportReport,
} from '../domain/comment-export.js';
import { exportPlaces, type ExportPlaces, type ShotPlace } from '../domain/export-places.js';
import { legacyOwner } from '../domain/people.js';
import type { ReviewComment } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { boundedCache } from './bounded-cache.js';
import { designExportSource, type DesignExportDeps } from './design-comment-export.js';
import { caseRank, listOf, textsOfComment, type ExportSource } from './export-source.js';
import { readReview, type ReviewDeps } from './review.js';

export interface ExportDeps extends Omit<ReviewDeps, 'blobs' | 'runtime'>, DesignExportDeps {
  /** The installation's origin, where the report's links lead. */
  origin: string;
}

/** What is under review: a revision of the screenshots (the default, the latest), or with `version`
    or `direction`, the design or a direction of it. */
export interface ExportOf {
  revision?: string | undefined;
  version?: string | undefined;
  direction?: string | undefined;
}

/* Manifests never change, so what export reads of them is kept by hash, bounded by shot count. */
const places = boundedCache<string, ExportPlaces>(20_000, (p) => p.shots.size + p.caseOrder.length + 1);

async function placesOf(deps: ExportDeps, manifestSha256: string): Promise<ExportPlaces> {
  const cached = places.get(manifestSha256);
  if (cached) return cached;
  const read = exportPlaces(JSON.parse(new TextDecoder().decode(await deps.blobs.read(manifestSha256))));
  places.set(manifestSha256, read);
  return read;
}

interface Found {
  caseId: string;
  comment: ReviewComment & { status: ExportItem['status'] };
}

interface Context {
  current: ExportPlaces;
  labels: ReadonlyMap<string, string>;
  own: ReadonlyMap<string, ExportPlaces>;
  reference: (id: string) => string;
}

/** The shot's skin and viewport labels: from the revision the comment was made on, else the one under review. */
const labelsOf = (place: ShotPlace | undefined) => ({ skin: place?.skin ?? null, viewport: place?.viewport ?? null });

/** A comment as export lists it: where it was made, and what its link can and cannot open. */
function itemOf({ caseId, comment }: Found, context: Context): ExportItem {
  const label = context.labels.get(comment.revision);
  const removed = label === undefined;
  const own = context.own.get(comment.revision)?.shots.get(comment.shot);
  return {
    id: comment.id,
    ref: context.reference(comment.id),
    case: caseId,
    shot: comment.shot,
    revision: { id: comment.revision, label: label ?? comment.revision.slice(0, 8) },
    ...labelsOf(own ?? context.current.shots.get(comment.shot)),
    ...(comment.pin && { pin: comment.pin }),
    status: comment.status,
    by: comment.by ?? legacyOwner,
    text: comment.text,
    ...textsOfComment(comment),
    removedRevision: removed,
    missingCapture: !removed && own?.case !== caseId,
  };
}

/** Each revision of the project that an exportable comment was made on, read from its manifest. */
async function ownPlaces(deps: ExportDeps, projectId: string, found: readonly Found[]) {
  const own = new Map<string, ExportPlaces>();
  for (const id of new Set(found.map((f) => f.comment.revision))) {
    const info = await deps.projects.revisionInfo(projectId, id);
    if (info?.id === id) own.set(id, await placesOf(deps, info.manifestSha256));
  }
  return own;
}

async function shotSource(deps: ExportDeps, projectId: string, revisionId: string): Promise<Outcome<ExportSource>> {
  const review = await readReview(deps, projectId, revisionId);
  if (!review.ok) return review;
  const project = await deps.projects.project(projectId);
  const revision = await deps.projects.revisionInfo(projectId, revisionId);
  if (!project || !revision) return fail(404, 'revision_not_found', 'No such project or revision.');
  const found: Found[] = [];
  let excluded = 0;
  for (const [caseId, entry] of Object.entries(review.value.file.cases))
    for (const comment of entry.comments) {
      const { status } = comment;
      if (exportable(status)) found.push({ caseId, comment: { ...comment, status } });
      else excluded++;
    }
  const context: Context = {
    current: await placesOf(deps, revision.manifestSha256),
    labels: new Map((await deps.projects.revisionRefs(projectId)).map((r) => [r.id, r.label])),
    own: await ownPlaces(deps, projectId, found),
    reference: deps.reference,
  };
  const byCase = caseRank(context.current.caseOrder);
  // A stable sort: within a case, comments keep the review's own order.
  const ordered = found.sort((a, b) => byCase(a.caseId, b.caseId)).map((f) => itemOf(f, context));
  const side = screenshotSide({ origin: deps.origin, project: projectId });
  const asked = { project, revision: { id: revision.id, label: revision.label }, excluded, side };
  return { ok: true, value: { list: await listOf(deps, ordered, asked), ordered, side } };
}

function sourceOf(deps: ExportDeps, project: string, { revision, version, direction }: ExportOf) {
  if (version === undefined && direction === undefined) return shotSource(deps, project, revision ?? 'latest');
  return designExportSource(deps, { project, direction }, { version: version ?? 'head', origin: deps.origin });
}

/** The comments that may be exported while reviewing that side, and how many may not. */
export async function listExport(deps: ExportDeps, projectId: string, of: ExportOf): Promise<Outcome<ExportList>> {
  const source = await sourceOf(deps, projectId, of);
  return source.ok ? { ok: true, value: source.value.list } : source;
}

export interface ExportRequest extends ExportOf {
  comments: readonly string[];
}
/** The Markdown report of the named comments; every one must be open or reopened in the project. */
export async function previewExport(
  deps: ExportDeps,
  projectId: string,
  request: ExportRequest,
): Promise<Outcome<ExportReport>> {
  if (request.comments.length > maxExported)
    return fail(400, 'invalid_request', `A report holds at most ${maxExported} comments.`);
  const source = await sourceOf(deps, projectId, request);
  if (!source.ok) return source;
  const known = new Set(source.value.ordered.map((item) => item.id));
  const refused = request.comments.filter((id) => !known.has(id));
  if (refused.length > 0)
    return fail(
      400,
      'comments_not_exportable',
      `Only open and reopened comments of what is under review can be exported; ${refused.length === 1 ? 'this one is' : 'these are'} not: ${refused.slice(0, 3).join(', ')}${refused.length > 3 ? ', …' : ''}.`,
    );
  const { list, ordered, side } = source.value;
  return { ok: true, value: exportReport(list, ordered, new Set(request.comments), side) };
}
