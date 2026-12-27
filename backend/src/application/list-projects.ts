/* Home's project list: each project's newest revision with its review progress, and a design's
   with the statuses of its screens. Only JSON is read, never an image: a revision's case ids, kept
   by manifest hash (none for a project nobody has reviewed), and a design's screens and states, kept
   by the hash of its states.json. */
import type { ProjectStore } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { screenStandings, stateKey } from '../domain/design-review.js';
import type { CarryDeps } from './carried-approvals.js';
import type { LookApprovals } from './review.js';
import { approvalsAt } from './moved-approvals.js';
import { screenStatesOf, stateDecisions } from './state-decisions.js';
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
  designs: Pick<DesignStore, 'design' | 'version' | 'named'>;
  results: CarryDeps['results'];
  runtime: CarryDeps['runtime'];
  designReviews: Pick<DesignReviewStore, 'read'>;
  reviews: Pick<ReviewStore, 'read'>;
  blobs: Pick<BlobStore, 'read' | 'put'>;
  looks: Pick<LookApprovals, 'lapses'>;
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

async function progressOf(
  deps: ListDeps,
  project: string,
  { id, manifestSha256 }: { id: string; manifestSha256: string },
): Promise<ReviewProgress> {
  const cases = (await deps.reviews.read(project))?.file.cases;
  // Nothing decided or commented yet (or nothing readable): no manifest needs reading.
  if (typeof cases !== 'object' || cases === null || Object.keys(cases).length === 0) return noProgress;
  const lapsed = await deps.looks.lapses(project, id, cases);
  return reviewProgress(cases, await casesOf(deps, manifestSha256), lapsed);
}

/** The version a project's statuses are counted at: the head, or for Home the one its card opens, the
    newest named, else the head. */
async function countedAt({ designs }: ListDeps, project: string, home: boolean) {
  const named = home ? (await designs.named(project)).at(-1) : undefined;
  return designs.version(project, named?.id ?? 'head');
}

/** A screen's status at that version, counted. Comments on screens it no longer has still count as open or fixed, since
    they still wait. */
async function designProgressOf(deps: ListDeps, project: string, home: boolean) {
  const shown = await countedAt(deps, project, home);
  const [screens, review] = await Promise.all([screenStatesOf(deps, shown), deps.designReviews.read(project)]);
  const progress = { ...noProgress, screens: screens.size, comparing: 0 };
  const decided = await stateDecisions(deps, project, review.decisions);
  const stored = { decisions: decided, comments: review.comments, parts: review.parts };
  const none = { decisions: [], lapsed: new Set<string>(), pending: new Set<string>() };
  const { decisions, lapsed, pending } = shown ? await approvalsAt(deps, project, shown, stored) : none;
  const holding = decisions.filter((d) => !lapsed.has(stateKey(d.screen, d.state)));
  for (const [screen, status] of Object.entries(screenStandings(screens, review.comments, holding).statuses))
    if (status !== 'undecided') progress[status]++;
    else if (screens.get(screen)?.some((state) => pending.has(stateKey(screen, state)))) progress.comparing++;
  countComments(progress, review.comments);
  if (!home || !shown) return { design: progress };
  // The head is shown unnamed only while no version has a name.
  const label = shown.name ?? 'v1 draft';
  return { design: progress, head: { version: shown.id, label, createdAt: shown.createdAt } };
}

async function latestOf(deps: ListDeps, { id, latest }: ProjectListing): Promise<ProjectSummary['latest']> {
  if (!latest) return null;
  const { manifestSha256, ...revision } = latest;
  const [review, refs] = await Promise.all([
    progressOf(deps, id, { id: latest.id, manifestSha256 }),
    deps.projects.revisionRefs(id),
  ]);
  return { ...revision, number: refs.length, review };
}

async function summarize(deps: ListDeps, project: ProjectListing, home: boolean): Promise<ProjectSummary> {
  const info = project.kind === 'design' ? await designProgressOf(deps, project.id, home) : { design: null };
  const latest = await latestOf(deps, project);
  const result: ProjectSummary = { ...project, latest, ...info };
  if (home && latest && project.kind === 'screenshots' && latest.summary.shots > 0) {
    const id = /^[0-9a-f]{32}$/.test(latest.id) ? latest.id : 'latest';
    result.thumbnail = `/api/v1/projects/${encodeURIComponent(project.id)}/revisions/${id}/thumbnail`;
  }
  return result;
}

/** Every project the caller sees, most recent first. */
export async function listProjects(
  deps: ListDeps,
  visible: (project: string) => boolean,
  home = false,
): Promise<{ projects: ProjectSummary[] }> {
  const projects: ProjectSummary[] = [];
  for (const project of await deps.projects.list())
    if (visible(project.id)) projects.push(await summarize(deps, project, home));
  return { projects };
}
