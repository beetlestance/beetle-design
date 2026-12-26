/* The comparison index of two revisions of one project, built from their manifests alone (no
   image is read) and kept by the pair of manifest hashes, which never change. */
import { compareManifests, type ComparableManifest, type ComparisonIndex } from '../domain/comparison.js';
import type { RevisionInfo } from '../domain/project.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectStore } from '../ports/project-store.js';
import { boundedCache, type BoundedCache } from './bounded-cache.js';

/** Entries kept across cached indexes, about 6 MB: half a pair of 20,000-capture revisions. */
export const comparisonCacheEntries = 20_000;

export interface CompareDeps {
  projects: Pick<ProjectStore, 'project' | 'revisionInfo' | 'revisionOwner'>;
  blobs: Pick<BlobStore, 'read'>;
  comparisons: Comparisons;
}

export interface Comparisons {
  cache: BoundedCache<string, ComparisonIndex>;
  /** Builds in progress, so two requests for one pair build it once. */
  building: Map<string, Promise<ComparisonIndex>>;
}

export const comparisons = (entries: number = comparisonCacheEntries): Comparisons => ({
  cache: boundedCache(entries, (index: ComparisonIndex) => index.entries.length + 1),
  building: new Map(),
});

type RevisionRef = Pick<RevisionInfo, 'id' | 'label' | 'createdAt'> & { cleared?: string };

export interface ComparisonView extends ComparisonIndex {
  project: { id: string; name: string };
  before: RevisionRef;
  after: RevisionRef;
}

type Resolved = RevisionInfo & { manifestSha256: string; cleared?: string };

async function resolve(
  deps: CompareDeps,
  projectId: string,
  revisionId: string,
  side: string,
): Promise<Outcome<Resolved>> {
  const found = await deps.projects.revisionInfo(projectId, revisionId);
  if (found) return { ok: true, value: found };
  const owner = revisionId === 'latest' ? undefined : await deps.projects.revisionOwner(revisionId);
  if (owner !== undefined)
    return fail(404, 'revision_in_other_project', `The ${side} revision belongs to another project.`);
  return fail(404, 'revision_not_found', `The ${side} revision is not a revision of this project.`);
}

async function manifest(deps: CompareDeps, sha256: string): Promise<ComparableManifest> {
  // Checked against its schema at seal; content-addressed, so it is the manifest that passed.
  return JSON.parse(new TextDecoder().decode(await deps.blobs.read(sha256))) as ComparableManifest;
}

async function build(deps: CompareDeps, before: string, after: string): Promise<ComparisonIndex> {
  const key = `${before}:${after}`;
  const cached = deps.comparisons.cache.get(key);
  if (cached) return cached;
  const running = deps.comparisons.building.get(key);
  if (running) return running;
  const work = (async () => compareManifests(await manifest(deps, before), await manifest(deps, after)))();
  deps.comparisons.building.set(key, work);
  try {
    const index = await work;
    deps.comparisons.cache.set(key, index);
    return index;
  } finally {
    deps.comparisons.building.delete(key);
  }
}

const ref = (r: Resolved): RevisionRef => ({
  id: r.id,
  label: r.label,
  createdAt: r.createdAt,
  ...(r.cleared ? { cleared: r.cleared } : {}),
});

/** Compares two revisions of a project; each is an id or `latest`. Unchanged entries are left out
    unless asked for: `counts.unchanged` still counts them, and any After capture with no entry is one. */
export async function compareRevisions(
  deps: CompareDeps,
  projectId: string,
  pair: { before: string; after: string; unchanged?: boolean },
): Promise<Outcome<ComparisonView>> {
  const { before: beforeId, after: afterId } = pair;
  const project = await deps.projects.project(projectId);
  if (!project) return fail(404, 'project_not_found', 'No such project.');
  const before = await resolve(deps, projectId, beforeId, 'Before');
  if (!before.ok) return before;
  const after = await resolve(deps, projectId, afterId, 'After');
  if (!after.ok) return after;
  const index = await build(deps, before.value.manifestSha256, after.value.manifestSha256);
  const entries = pair.unchanged ? index.entries : index.entries.filter((e) => e.kind !== 'unchanged');
  return {
    ok: true,
    value: { project, before: ref(before.value), after: ref(after.value), counts: index.counts, entries },
  };
}
