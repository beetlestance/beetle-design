/* The approvals of a screenshot project that do not hold at a revision: those whose screenshots
   look different there from the ones approved (docs/system/review.md#approvals-and-newer-screenshots).
   Reads manifests only; a comparison nobody has made yet is asked of the queue. */
import { setImmediate } from 'node:timers/promises';
import type { ComparableManifest } from '../domain/comparison.js';
import {
  changesByCase,
  judgedByLook,
  lapseOf,
  pairKey,
  pairsToCompare,
  type CaseChange,
  type CaseLapse,
} from '../domain/look-approvals.js';
import type { ReviewCase, ReviewFile } from '../domain/review.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { ReviewStore } from '../ports/review-store.js';
import { boundedCache } from './bounded-cache.js';
import type { LookQueue } from './look-queue.js';
import { readReview, type LookApprovals } from './review.js';

export interface LookDeps {
  projects: ProjectStore;
  reviews: ReviewStore;
  blobs: Pick<BlobStore, 'read'>;
  queue: LookQueue;
  report: (context: string, error: unknown) => void;
}

export interface Looks extends LookApprovals {
  /** Every project's newest revision, one after another, for whatever was never compared. */
  lookAll(): Promise<void>;
  stop(): Promise<void>;
}

/* Manifests never change, so what differs between two is kept by their hashes, bounded by shots. */
const compared = boundedCache<string, Map<string, CaseChange>>(20_000, (cases) =>
  [...cases.values()].reduce((sum, c) => sum + c.ended.length + c.pairs.length, 1),
);

async function changesBetween(deps: LookDeps, before: string, after: string) {
  const key = `${before}:${after}`;
  const cached = compared.get(key);
  if (cached) return cached;
  const manifest = async (sha256: string) =>
    JSON.parse(new TextDecoder().decode(await deps.blobs.read(sha256))) as ComparableManifest;
  const changes = changesByCase(await manifest(before), await manifest(after));
  compared.set(key, changes);
  return changes;
}

/** The cases whose approval was made on a revision older than this one, by that revision. */
async function approvedBefore(deps: LookDeps, projectId: string, revisionId: string, cases: ReviewFile['cases']) {
  const order = new Map((await deps.projects.revisionRefs(projectId)).map((r, i) => [r.id, i]));
  const here = order.get(revisionId) ?? -1;
  const byRevision = new Map<string, [string, ReviewCase][]>();
  for (const [caseId, entry] of Object.entries(cases)) {
    const on = entry.decidedOn?.revision;
    if (!on || !judgedByLook(entry) || (order.get(on) ?? here) >= here) continue;
    const list = byRevision.get(on) ?? [];
    byRevision.set(on, list);
    list.push([caseId, entry]);
  }
  return byRevision;
}

/** Each of those cases that differs at all from what was approved. */
async function differing(deps: LookDeps, projectId: string, revisionId: string, cases: ReviewFile['cases']) {
  const found = new Map<string, CaseChange>();
  if (!Object.values(cases).some(judgedByLook)) return found;
  const now = await deps.projects.revisionInfo(projectId, revisionId);
  if (!now) return found;
  for (const [on, list] of await approvedBefore(deps, projectId, now.id, cases)) {
    const then = await deps.projects.revisionInfo(projectId, on);
    if (!then) continue;
    const changes = await changesBetween(deps, then.manifestSha256, now.manifestSha256);
    for (const [caseId] of list) {
      const change = changes.get(caseId);
      if (change) found.set(caseId, change);
    }
  }
  return found;
}

export function lookApprovals(deps: LookDeps): Looks {
  let stopped = false;

  const lapses: Looks['lapses'] = async (projectId, revisionId, cases) => {
    const changed = await differing(deps, projectId, revisionId, cases);
    const pairs = [...changed.values()].flatMap(pairsToCompare);
    const found = await deps.queue.found(pairs);
    deps.queue.want(pairs.filter((pair) => !found.has(pairKey(pair))));
    const lapsed = new Map<string, CaseLapse>();
    for (const [caseId, change] of changed) {
      const lapse = lapseOf(change, (pair) => found.get(pairKey(pair)));
      if (lapse) lapsed.set(caseId, lapse);
    }
    return lapsed;
  };

  const look: Looks['look'] = async (projectId) => {
    try {
      const review = await readReview(deps, projectId, 'latest');
      if (review.ok) await lapses(projectId, 'latest', review.value.file.cases);
    } catch (error) {
      deps.report(`looking at the approvals of ${projectId}`, error);
    }
  };

  return {
    lapses,
    look,
    async lookAll() {
      try {
        for (const project of await deps.projects.list()) {
          if (stopped) return;
          if (project.latest) await look(project.id);
          await setImmediate();
        }
      } catch (error) {
        deps.report('looking at the approvals', error);
      }
    },
    async stop() {
      stopped = true;
      await deps.queue.stop();
    },
  };
}
