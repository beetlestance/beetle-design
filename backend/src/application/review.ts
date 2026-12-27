/* Reads and writes a project's review.json through one of its revisions (decision 014). New
   comments and decisions point at revisions by id; their shots come from those manifests. */
import { emptyReview, reviewLimits, versionFromIfMatch, type Actor, type ReviewFile } from '../domain/review.js';
import type { StoredReview } from '../domain/review.js';
import {
  maxNamedRevisions,
  namedRevisions,
  revisionByName,
  shotsByCase,
  type Anchors,
  type RevisionShots,
} from '../domain/review-anchors.js';
import { hasLabelledResolutions, isLegacy, legacyDecisionRevisions } from '../domain/review-legacy.js';
import { upgradeLegacy, upgradeResolutions } from '../domain/review-legacy.js';
import { mergeReview, type Merged } from '../domain/review-merge.js';
import type { CaseLapse } from '../domain/look-approvals.js';
import { caseStatus } from '../domain/review-status.js';
import { judgedRevisions } from '../domain/screenshots.js';
import type { AuditEvent } from '../domain/audit.js';
import { actorsOf, peopleOf, type Directory } from '../domain/people.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectStore, RevisionDetail } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';

export interface ReviewDeps {
  projects: ProjectStore;
  reviews: ReviewStore;
  blobs: Pick<BlobStore, 'read'>;
  now: () => Date;
  newId: () => string;
  /** The provider accounts known here: who each actor is, and who `admin` is. */
  directory: (actors: Iterable<string>) => Promise<Directory>;
  looks: LookApprovals;
}

/** Which approvals newer screenshots have ended (look-approvals.ts). */
export interface LookApprovals {
  /** The cases whose approval does not hold at the revision, an id or `latest`, and why. */
  lapses(projectId: string, revisionId: string, cases: ReviewFile['cases']): Promise<ReadonlyMap<string, CaseLapse>>;
  /** Asks for whatever the newest revision still needs compared. */
  look(projectId: string): Promise<void>;
}

/** What reading a stored review needs. */
export type ReviewReads = Pick<ReviewDeps, 'projects' | 'reviews' | 'blobs'>;

/** A review as the installation answers it through a revision: with each case's status there, the
    approvals that revision has ended (`lapsed`), who is reading, and `people`, each actor it names
    as a display name. */
export async function asAnswered(
  deps: Pick<ReviewDeps, 'directory' | 'looks'>,
  { file, projectId, revisionId }: { file: ReviewFile; projectId: string; revisionId: string },
  you: string,
): Promise<ReviewFile> {
  const actors = actorsOf(file);
  const lapsed = await deps.looks.lapses(projectId, revisionId, file.cases);
  const statuses = Object.fromEntries(
    Object.entries(file.cases).map(([id, entry]) => [id, caseStatus(entry, lapsed.has(id))]),
  );
  const why = lapsed.size > 0 ? { lapsed: Object.fromEntries(lapsed) } : {};
  return { ...file, statuses, ...why, you, people: peopleOf(actors, await deps.directory(actors)) };
}

export interface ReviewWrite {
  projectId: string;
  revisionId: string;
  /** The request's If-Match header, as sent. */
  ifMatch: string | undefined;
  file: ReviewFile;
  actor: Actor;
  /** The audit row of one of the writer's comments deleted by this write. */
  record: (deleted: Merged['deleted'][number]) => AuditEvent;
}

const changed = () =>
  fail(409, 'review_changed', 'The review changed since it was read; read it again and redo your changes.');

/** Why the store did not write: a revision judged anew has no pictures, or another write came first. */
async function refused(deps: ReviewReads, projectId: string, judged: readonly string[]) {
  for (const id of judged)
    if ((await deps.projects.revision(projectId, id))?.revision.cleared)
      return fail(
        409,
        'pictures_cleared',
        'The pictures of this version were cleared, so it takes no new comment or approval.',
      );
  return changed();
}

/* Manifests are content-addressed and never change, so a few parsed ones are kept by hash. */
const parsed = new Map<string, RevisionShots>();
const keep = 8;

async function shotsOf(deps: ReviewReads, manifestSha256: string): Promise<RevisionShots> {
  const cached = parsed.get(manifestSha256);
  if (cached) return cached;
  const shots = shotsByCase(JSON.parse(new TextDecoder().decode(await deps.blobs.read(manifestSha256))));
  parsed.set(manifestSha256, shots);
  for (const key of parsed.keys()) if (parsed.size > keep) parsed.delete(key);
  return shots;
}

/** Each named revision of the project, read from its manifest; unknown ids are left out. */
async function loadShots(deps: ReviewReads, projectId: string, ids: Iterable<string>) {
  const loaded = new Map<string, RevisionShots>();
  for (const id of new Set(ids)) {
    const detail = await deps.projects.revision(projectId, id);
    if (detail && detail.revision.id === id) loaded.set(id, await shotsOf(deps, detail.manifestSha256));
  }
  return loaded;
}

/** A review stored before version 2, as version 2 (domain/review-legacy.ts). */
async function upgraded(deps: ReviewReads, projectId: string, file: ReviewFile): Promise<ReviewFile> {
  const revisions = await deps.projects.revisionRefs(projectId);
  const loaded = await loadShots(deps, projectId, legacyDecisionRevisions(file, revisions).values());
  return upgradeLegacy(file, revisions, (id) => loaded.get(id));
}

async function load(
  deps: ReviewReads,
  projectId: string,
  revisionId: string,
): Promise<Outcome<{ detail: RevisionDetail; stored: StoredReview }>> {
  const detail = await deps.projects.revision(projectId, revisionId);
  if (!detail) return fail(404, 'revision_not_found', 'No such project or revision.');
  const stored = (await deps.reviews.read(projectId)) ?? { version: 0, file: emptyReview(detail.project.name) };
  if (isLegacy(stored.file)) stored.file = await upgraded(deps, projectId, stored.file);
  if (hasLabelledResolutions(stored.file))
    stored.file = upgradeResolutions(stored.file, await deps.projects.revisionRefs(projectId));
  return { ok: true, value: { detail, stored } };
}

/** The review of the revision's project; version 0 and no cases when nobody has written one. */
export async function readReview(
  deps: ReviewReads,
  projectId: string,
  revisionId: string,
): Promise<Outcome<StoredReview>> {
  const loaded = await load(deps, projectId, revisionId);
  return loaded.ok ? { ok: true, value: loaded.value.stored } : loaded;
}

/** Applies a written review if it was read at the current version and follows the lifecycle rules. */
export async function writeReview(deps: ReviewDeps, request: ReviewWrite): Promise<Outcome<StoredReview>> {
  if (request.ifMatch === undefined)
    return fail(428, 'precondition_required', 'Send If-Match with the ETag the review was read with.');
  const expected = versionFromIfMatch(request.ifMatch);
  if (expected === undefined) return fail(400, 'invalid_request', 'If-Match must be one ETag such as "v3".');
  const loaded = await load(deps, request.projectId, request.revisionId);
  if (!loaded.ok) return loaded;
  const { detail, stored: current } = loaded.value;
  if (current.version !== expected) return changed();
  const named = namedRevisions(current.file, request.file, detail.revision.id);
  if (named.size > maxNamedRevisions)
    return fail(
      422,
      'review_refused',
      `New comments and decisions name ${named.size} revisions; at most 20 at a time.`,
    );
  const shots = await loadShots(deps, request.projectId, named);
  // Read before the merge, which names revisions synchronously; a fix's revision is looked up here.
  const refs = await deps.projects.revisionRefs(request.projectId);
  const lapsed = await deps.looks.lapses(request.projectId, detail.revision.id, current.file.cases);
  const anchors: Anchors = {
    lapsed: new Set(lapsed.keys()),
    current: detail.revision.id,
    shots: (id) => shots.get(id),
    revisionNamed: (name) => revisionByName(refs, name),
  };
  const merged = mergeReview(current.file, request.file, request.actor, deps.now().toISOString(), anchors);
  if (!merged.ok) return merged;
  const { file, deleted } = merged.value;
  const text = JSON.stringify(file);
  if (text === JSON.stringify(current.file)) return { ok: true, value: current };
  if (new TextEncoder().encode(text).length > reviewLimits.bytes)
    return fail(413, 'review_too_large', 'The review would be larger than 8 MiB.');
  // The store checks the version and writes in one statement: a write that landed since `load`
  // read the review makes this one fail, never overwrite it.
  const records = deleted.map(request.record);
  const judged = judgedRevisions(current.file, file);
  if (!(await deps.reviews.write(request.projectId, expected, file, deps.now().toISOString(), { records, judged })))
    return refused(deps, request.projectId, judged);
  // An approval made on an older revision has newer screenshots to be compared with.
  void deps.looks.look(request.projectId);
  return { ok: true, value: { version: expected + 1, file } };
}
