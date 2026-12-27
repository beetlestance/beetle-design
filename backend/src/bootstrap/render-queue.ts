import { fillAnalysis } from '../application/render-analysis.js';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import type { ResultDeps } from '../application/design-results.js';
import type { WorkspaceDeps } from '../application/direction-files.js';
import { renderPair, type Pair } from '../application/render-pair.js';

type Deps = WorkspaceDeps & ResultDeps & { designReviews: DesignReviewStore };
type Task = { id: string; project: string; attempt: number };
export function renderQueue(dir: string, deps: Deps) {
  const db = new DatabaseSync(join(dir, 'render-queue.sqlite'));
  db.exec(
    'CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,project TEXT,attempt INTEGER DEFAULT 0,ready INTEGER);CREATE INDEX IF NOT EXISTS byProject ON jobs(project)',
  );
  const first = db.prepare('SELECT * FROM jobs ORDER BY ready,rowid LIMIT 1');
  let timer: NodeJS.Timeout | undefined;
  let current: { task: Task; stop: AbortController } | undefined;
  let closed = false;
  const schedule = () => {
    if (closed || current) return;
    clearTimeout(timer);
    const task = first.get();
    if (task) timer = setTimeout(() => void run(), Math.max(0, Number(task.ready) - Date.now())).unref();
  };
  const enqueue = (project: string, pair?: Pair) => {
    if (closed) return;
    const id = pair ? JSON.stringify(pair) : project;
    if (!pair) {
      db.prepare('INSERT OR REPLACE INTO jobs(id,project,ready) VALUES(?,?,?)').run(id, project, Date.now() + 600);

      if (current?.task.id === id) current.stop.abort();
      schedule();
      return;
    }
    db.prepare(
      'INSERT OR IGNORE INTO jobs(id,project,ready) SELECT ?,?,? WHERE (SELECT count(*) FROM jobs WHERE project=?)<256',
    ).run(id, project, Date.now());
    schedule();
  };
  async function run() {
    const task = first.get() as Task | undefined;
    if (!task || closed || current) return;
    const stop = new AbortController();
    current = { task, stop };
    try {
      const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(30 * 60 * 1000)]);
      if (task.id === task.project) await head(deps, task.project, signal);
      else await renderPair(deps, JSON.parse(task.id) as Pair, signal);
      if (!stop.signal.aborted) db.prepare('DELETE FROM jobs WHERE id=?').run(task.id);
    } catch (error) {
      if (!stop.signal.aborted) {
        deps.runtime.report('Comparison failed', error);
        if (task.attempt >= 2) db.prepare('DELETE FROM jobs WHERE id=?').run(task.id);
        else
          db.prepare('UPDATE jobs SET attempt=attempt+1,ready=? WHERE id=?').run(
            Date.now() + 3000 * (task.attempt + 1),
            task.id,
          );
      }
    } finally {
      current = undefined;
      schedule();
    }
  }
  schedule();
  return {
    enqueue,
    pending: (project: string) => !!db.prepare('SELECT 1 FROM jobs WHERE project=?').get(project),
    close: () => {
      closed = true;
      clearTimeout(timer);
      current?.stop.abort();
      db.close();
    },
  };
}

/** A checkpoint against the preceding named version, then earlier approved screens only. */
async function head(deps: Deps, project: string, signal: AbortSignal) {
  const now = await deps.designs.version(project, 'head');
  if (!now) return;
  const prior = (await deps.designs.named(project)).filter((v) => v.seq < now.seq).at(-1);
  const previous = prior?.id ?? (await deps.designs.versions(project, 2)).versions[1]?.id;
  if (previous) await compareHead(deps, { project, version: now.id, against: previous }, signal);
  await fillAnalysis(deps, project, now.id, signal);
}
async function compareHead(deps: Deps, { project, version, against: previous }: Pair, signal: AbortSignal) {
  await renderPair(deps, { project, version, against: previous }, signal);
  const { decisions } = await deps.designReviews.read(project);
  const earlier = new Map<string, Set<string>>();
  for (const d of decisions) {
    if (d.decision !== 'approved' || d.version === version || d.version === previous) continue;
    const screens = earlier.get(d.version) ?? new Set<string>();
    screens.add(d.screen);
    earlier.set(d.version, screens);
  }
  for (const [against, only] of earlier) {
    signal.throwIfAborted();
    await renderPair(deps, { project, version, against }, signal, only);
  }
}
