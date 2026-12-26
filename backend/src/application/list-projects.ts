/* Home's project list: each project's newest revision with its review progress, and a design's
   with the statuses of its screens. Only JSON is read, never an image: a revision's case ids, kept
   by manifest hash (none for a project nobody has reviewed), and a design's screen ids, kept by the
   hash of its states.json. */
import type { ProjectStore } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { screenStatuses } from '../domain/design-review.js';
import { lapsedApprovals, type CarryDeps } from './carried-approvals.js';
import type { ProjectListing, ProjectSummary } from '../domain/project.js';
import {
  countComments,
  manifestCaseIds,
  noProgress,
  reviewProgress,
  type ReviewProgress,
} from '../domain/review-progress.js';

export interface ListDeps {
  projects: Pick<ProjectStore, 'list' | 'revisionRefs'>;
  designs: Pick<DesignStore, 'design' | 'version'>;
  results: CarryDeps['results'];
  runtime: CarryDeps['runtime'];
  designReviews: Pick<DesignReviewStore, 'read'>;
  reviews: Pick<ReviewStore, 'read'>;
  blobs: Pick<BlobStore, 'read' | 'put'>;
}

/* Manifests are content-addressed and never change, so the case ids of a few are kept by hash. */
const caseIds = new Map<string, ReadonlySet<string>>();
const keep = 32;

async function casesOf(deps: ListDeps, manifestSha256: string): Promise<ReadonlySet<string>> {
  const cached = caseIds.get(manifestSha256);
  if (cached) return cached;
  const ids = manifestCaseIds(JSON.parse(new TextDecoder().decode(await deps.blobs.read(manifestSha256))));
  caseIds.set(manifestSha256, ids);
  for (const key of caseIds.keys()) if (caseIds.size > keep) caseIds.delete(key);
  return ids;
}

async function progressOf(deps: ListDeps, project: string, manifestSha256: string): Promise<ReviewProgress> {
  const cases = (await deps.reviews.read(project))?.file.cases;
  // Nothing decided or commented yet (or nothing readable): no manifest needs reading.
  if (typeof cases !== 'object' || cases === null || Object.keys(cases).length === 0) return noProgress;
  return reviewProgress(cases, await casesOf(deps, manifestSha256));
}

/* A states.json never changes under its hash. */
const screenIds = new Map<string, readonly string[]>();

type Head = Awaited<ReturnType<DesignStore['version']>>;

async function screensOf(deps: ListDeps, head: Head): Promise<readonly string[]> {
  const sha256 = head?.files.find((file) => file.path === 'states.json')?.sha256;
  if (!sha256) return [];
  const cached = screenIds.get(sha256);
  if (cached) return cached;
  const states = JSON.parse(new TextDecoder().decode(await deps.blobs.read(sha256))) as { screens?: object };
  const ids = Object.keys(states.screens ?? {});
  screenIds.set(sha256, ids);
  for (const key of screenIds.keys()) if (screenIds.size > keep) screenIds.delete(key);
  return ids;
}

/** A screen's status at the head version, counted; comments on screens it no longer has still count
    as open or fixed, since they still wait. */
async function designProgressOf(deps: ListDeps, project: string) {
  const head = await deps.designs.version(project, 'head');
  const [screens, review] = await Promise.all([screensOf(deps, head), deps.designReviews.read(project)]);
  const progress = { ...noProgress, screens: screens.length, comparing: 0 };
  const none = { lapsed: new Set<string>(), pending: new Set<string>() };
  const { lapsed, pending } = head ? await lapsedApprovals(deps, project, head, review.decisions) : none;
  const holding = review.decisions.filter((d) => !lapsed.has(d.screen));
  for (const [screen, status] of Object.entries(screenStatuses(screens, review.comments, holding)))
    if (status !== 'undecided') progress[status]++;
    else if (pending.has(screen)) progress.comparing++;
  countComments(progress, review.comments);
  return progress;
}

async function latestOf(deps: ListDeps, { id, latest }: ProjectListing): Promise<ProjectSummary['latest']> {
  if (!latest) return null;
  const { manifestSha256, ...revision } = latest;
  const [review, refs] = await Promise.all([progressOf(deps, id, manifestSha256), deps.projects.revisionRefs(id)]);
  return { ...revision, number: refs.length, review };
}

async function summarize(deps: ListDeps, project: ProjectListing): Promise<ProjectSummary> {
  const design = project.kind === 'design' ? await designProgressOf(deps, project.id) : null;
  return { ...project, latest: await latestOf(deps, project), design };
}

/** Every project the caller sees, most recent first. */
export async function listProjects(
  deps: ListDeps,
  visible: (project: string) => boolean,
): Promise<{ projects: ProjectSummary[] }> {
  const projects: ProjectSummary[] = [];
  for (const project of await deps.projects.list())
    if (visible(project.id)) projects.push(await summarize(deps, project));
  return { projects };
}
