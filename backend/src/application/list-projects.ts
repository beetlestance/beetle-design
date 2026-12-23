/* Home's project list: each project's newest revision with its review progress. A project nobody
   has reviewed costs no read beyond the list; one with a review reads its stored review and the
   case ids of the revision's manifest (JSON, never an image), kept by manifest hash. */
import type { ProjectStore } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectListing, ProjectSummary } from '../domain/project.js';
import { manifestCaseIds, noProgress, reviewProgress, type ReviewProgress } from '../domain/review-progress.js';

export interface ListDeps {
  projects: Pick<ProjectStore, 'list'>;
  reviews: Pick<ReviewStore, 'read'>;
  blobs: Pick<BlobStore, 'read'>;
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

async function summarize(deps: ListDeps, project: ProjectListing): Promise<ProjectSummary> {
  if (!project.latest) return { ...project, latest: null };
  const { manifestSha256, ...latest } = project.latest;
  return { ...project, latest: { ...latest, review: await progressOf(deps, project.id, manifestSha256) } };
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
