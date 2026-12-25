/* Clearing old screenshots (docs/system/services.md#old-screenshots): each project's versions past
   the newest, but for those its review holds on to, lose their pictures. The version, its manifest,
   comments and decisions stay. A file goes only when nothing names it, by the removals' rule and
   under its hash's lock. */
import type { AuditEvent } from '../domain/audit.js';
import { heldRevisions, keptVersions, type Keeping } from '../domain/screenshots.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { ScreenshotStore } from '../ports/screenshot-store.js';
import type { UploadStore } from '../ports/upload-store.js';
import { deleteUnusedBlobs } from './blob-lock.js';
import { readReview, type ReviewReads } from './review.js';

export interface ClearingDeps extends ReviewReads {
  screenshots: ScreenshotStore;
  blobs: Pick<BlobStore, 'read' | 'remove'>;
  uploads: Pick<UploadStore, 'knownBlobs'>;
  now: () => Date;
  newId: () => string;
  report: (context: string, error: unknown) => void;
}

export interface Clearing {
  /** Clears what is due, if the setting says so. Asked again while running, it runs once more. */
  run(): Promise<void>;
  keeping(): Promise<Keeping>;
  usage(): Promise<number>;
  /** What clearing would take now: how many versions, and the bytes it would free. */
  preview(): Promise<{ versions: number; bytes: number }>;
  /** Changes the setting, with its audit row; turning clearing on starts it. */
  keep(keep: Keeping, by: { actor: string; address: string | null }): Promise<void>;
  /** No further step is started; answers once a run under way has ended. */
  stop(): Promise<void>;
}

/** The project's versions due to lose their pictures, and the review version that says so. */
async function due(deps: ClearingDeps, projectId: string) {
  const old = await deps.screenshots.old(projectId, keptVersions);
  if (old.length === 0) return undefined;
  const review = await readReview(deps, projectId, 'latest');
  if (!review.ok) return undefined;
  const held = heldRevisions(review.value.file);
  const revisions = old.filter((r) => r.cleared || !held.has(r.id));
  return { revisions, reviewVersion: review.value.version };
}

const event = (deps: ClearingDeps, fields: Partial<AuditEvent> & Pick<AuditEvent, 'action'>): AuditEvent => ({
  id: deps.newId(),
  at: deps.now().toISOString(),
  kind: 'access',
  actor: null,
  target: null,
  project: null,
  address: null,
  outcome: 'ok',
  detail: null,
  repeatKey: null,
  count: 1,
  ...fields,
});

/** "12.4 MB", in decimal units. */
function size(bytes: number): string {
  const units = ['bytes', 'kB', 'MB', 'GB', 'TB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(bytes, 1)) / 3));
  return `${power ? (bytes / 1000 ** power).toFixed(1) : bytes} ${units[power]}`;
}

interface Tally {
  versions: number;
  bytes: number;
}

const yields = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** One version, a batch at a time; false when the setting or the review changed. */
async function clearVersion(
  deps: ClearingDeps,
  step: { projectId: string; revisionId: string; reviewVersion: number },
  tally: Tally,
  stopping: () => boolean,
): Promise<boolean> {
  while (!stopping()) {
    const cleared = await deps.screenshots.clear({ ...step, at: deps.now().toISOString() });
    if (cleared === 'changed') return false;
    if (cleared.first) tally.versions++;
    await deleteUnusedBlobs(
      deps,
      cleared.dropped.map((blob) => blob.sha256),
    );
    tally.bytes += cleared.dropped.reduce((sum, blob) => sum + blob.size, 0);
    if (cleared.done) return true;
    await yields();
  }
  return false;
}

/** One project, with one audit row for what was cleared. A review written meanwhile ends the
    project's turn; the next run reads it again. */
async function clearProject(deps: ClearingDeps, projectId: string, stopping: () => boolean) {
  const work = await due(deps, projectId);
  const tally = { versions: 0, bytes: 0 };
  try {
    for (const revision of work?.revisions ?? []) {
      const step = { projectId, revisionId: revision.id, reviewVersion: work?.reviewVersion ?? 0 };
      if (stopping() || !(await clearVersion(deps, step, tally, stopping))) return;
      await yields();
    }
  } finally {
    if (tally.versions > 0) {
      const versions = `${tally.versions} ${tally.versions === 1 ? 'version' : 'versions'}`;
      const detail = `Pictures cleared from ${versions}, ${size(tally.bytes)} freed`;
      await deps.screenshots.record(event(deps, { action: 'screenshots_cleared', project: projectId, detail }));
    }
  }
}

async function clearDue(deps: ClearingDeps, stopping: () => boolean) {
  if ((await deps.screenshots.keeping()) !== 'newest') return;
  for (const projectId of await deps.screenshots.projects(keptVersions)) {
    if (stopping()) return;
    await clearProject(deps, projectId, stopping).catch((error: unknown) =>
      deps.report(`clearing screenshots of ${projectId}`, error),
    );
  }
}

async function preview(deps: ClearingDeps) {
  const ids: string[] = [];
  let versions = 0;
  for (const projectId of await deps.screenshots.projects(keptVersions)) {
    const work = await due(deps, projectId);
    for (const revision of work?.revisions ?? []) {
      ids.push(revision.id);
      if (!revision.cleared) versions++;
    }
  }
  return { versions, bytes: ids.length ? await deps.screenshots.freed(ids) : 0 };
}

const said: Record<Keeping, string> = {
  newest: `The newest ${keptVersions} versions of each project`,
  all: 'Keep all',
};

export function screenshotClearing(deps: ClearingDeps): Clearing {
  let running: Promise<void> | undefined;
  let again = false;
  let stopping = false;
  const work = async () => {
    do {
      again = false;
      await clearDue(deps, () => stopping);
    } while (again && !stopping);
  };
  const run = () => {
    if (running) {
      again = true;
      return running;
    }
    if (stopping) return Promise.resolve();
    running = work()
      .catch((error: unknown) => deps.report('clearing screenshots', error))
      .finally(() => {
        running = undefined;
      });
    return running;
  };
  return {
    run,
    keeping: () => deps.screenshots.keeping(),
    usage: () => deps.screenshots.usage(),
    preview: () => preview(deps),
    keep: async (keep, by) => {
      const record = event(deps, { action: 'screenshots_setting_changed', detail: said[keep], ...by });
      await deps.screenshots.setKeeping(keep, record);
      if (keep === 'newest') void run();
    },
    stop: async () => {
      stopping = true;
      await running;
    },
  };
}
