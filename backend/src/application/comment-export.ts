/* Comment export (decision 021): the comments a reviewer may export while reviewing one revision,
   and the Markdown report of a selection. Both read the review as review.json does and write
   nothing, so the review and its version stay as they are. */
import {
  exportable,
  exportReport,
  maxExported,
  type ExportItem,
  type ExportList,
  type ExportReport,
} from '../domain/comment-export.js';
import { historyOf } from '@beetle-design/contracts';
import { exportPlaces, type ExportPlaces, type ShotPlace } from '../domain/export-places.js';
import { hasMarkup } from '../domain/export-text.js';
import { legacyOwner, peopleOf } from '../domain/people.js';
import type { ReviewComment } from '../domain/review.js';
import { fail, type Outcome } from '../domain/upload.js';
import { boundedCache } from './bounded-cache.js';
import { readReview, type ReviewDeps } from './review.js';

export interface ExportDeps extends ReviewDeps {
  /** The stable export reference of a comment id (`BD-` and a fixed-length digest of the id). */
  reference: (commentId: string) => string;
  /** The installation's origin, where the report's links lead. */
  origin: string;
}

/** The list, and every item of it in the review's case order. */
interface ExportSource {
  list: ExportList;
  ordered: ExportItem[];
}

/* Manifests never change, so what export reads of them is kept by hash, bounded by shot count. */
const places = boundedCache<string, ExportPlaces>(80_000, (p) => p.shots.size + p.caseOrder.length + 1);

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

/** What was done with the comment since it was made. */
function historyListed(comment: Found['comment']) {
  const history = historyOf<NonNullable<ReviewComment['history']>[number]>(comment).map(({ kind, by, text }) => ({
    kind,
    ...(by !== undefined && { by }),
    ...(text !== undefined && { text }),
  }));
  return history.length > 0 ? { history } : {};
}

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
    ...historyListed(comment),
    removedRevision: removed,
    missingCapture: !removed && own?.case !== caseId,
    plainText: [comment.text, ...historyOf(comment).map((step) => step.text ?? '')].some(hasMarkup),
  };
}

/** Cases in the revision under review in its section order; any other case after them, by id. */
function caseRank(order: readonly string[]) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return (a: string, b: string) =>
    (rank.get(a) ?? order.length) - (rank.get(b) ?? order.length) || (a < b ? -1 : a > b ? 1 : 0);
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

async function exportSource(deps: ExportDeps, projectId: string, revisionId: string): Promise<Outcome<ExportSource>> {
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
  const actors = ordered.flatMap((item) => [item.by, ...(item.history ?? []).flatMap((step) => step.by ?? [])]);
  const list: ExportList = {
    project,
    revision: { id: revision.id, label: revision.label },
    current: ordered.filter((item) => item.revision.id === revision.id),
    earlier: ordered.filter((item) => item.revision.id !== revision.id),
    excluded,
    people: peopleOf(actors, await deps.directory(actors)),
  };
  return { ok: true, value: { list, ordered } };
}

/** The comments that may be exported while reviewing the revision, and how many may not. */
export async function listExport(
  deps: ExportDeps,
  projectId: string,
  revisionId: string,
): Promise<Outcome<ExportList>> {
  const source = await exportSource(deps, projectId, revisionId);
  return source.ok ? { ok: true, value: source.value.list } : source;
}

export interface ExportRequest {
  revision: string;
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
  const source = await exportSource(deps, projectId, request.revision);
  if (!source.ok) return source;
  const known = new Set(source.value.ordered.map((item) => item.id));
  const refused = request.comments.filter((id) => !known.has(id));
  if (refused.length > 0)
    return fail(
      400,
      'comments_not_exportable',
      `Only open and reopened comments of this project can be exported; ${refused.length === 1 ? 'this one is' : 'these are'} not: ${refused.slice(0, 3).join(', ')}${refused.length > 3 ? ', …' : ''}.`,
    );
  const links = { origin: deps.origin, project: projectId };
  return { ok: true, value: exportReport(source.value.list, source.value.ordered, new Set(request.comments), links) };
}
