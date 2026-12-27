import { fillAnalysis } from '../application/render-analysis.js';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import type { ResultDeps } from '../application/design-results.js';
import type { WorkspaceDeps } from '../application/direction-files.js';
import { renderLog, type Task } from './render-log.js';
import { renderPair, type Job, type Pair } from '../application/render-pair.js';

type Deps = WorkspaceDeps & ResultDeps & { designReviews: DesignReviewStore };
export function renderQueue(dir: string, deps: Deps) {
  const db = new DatabaseSync(join(dir, 'render-queue.sqlite'));
  db.exec(
    'CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,project TEXT,attempt INTEGER DEFAULT 0,ready INTEGER);CREATE INDEX IF NOT EXISTS byProject ON jobs(project)',
  );
  // Approvals wait on the head's comparison; a pair somebody asked for, maybe of an old draft, comes after.
  const first = db.prepare('SELECT * FROM jobs ORDER BY id<>project,ready,rowid LIMIT 1');
  let timer: NodeJS.Timeout | undefined;
  let current: { task: Task; stop: AbortController } | undefined;
  let closed = false;
  const log = renderLog();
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
      log.asked(id);
      // A pair stopped here keeps its place and what it drew.
      if (current?.task.project === project) current.stop.abort();
      schedule();
      return;
    }
    const added = db
      .prepare(
        'INSERT OR IGNORE INTO jobs(id,project,ready) SELECT ?,?,? WHERE (SELECT count(*) FROM jobs WHERE project=?)<256',
      )
      .run(id, project, Date.now());
    if (added.changes) log.asked(id);
    schedule();
  };
  async function run() {
    const task = first.get() as Task | undefined;
    if (!task || closed || current) return;
    const stop = new AbortController();
    current = { task, stop };
    const said = log.start(task);
    const job = { signal: stop.signal, saved: said.saved, about: said.about };
    try {
      if (task.id === task.project) await head(deps, task.project, job);
      else await renderPair(deps, JSON.parse(task.id) as Pair, job);
      if (!stop.signal.aborted) db.prepare('DELETE FROM jobs WHERE id=?').run(task.id);
      said.end(stop.signal.aborted ? 'replaced' : 'done');
    } catch (error) {
      if (!stop.signal.aborted) deps.runtime.report('Comparison failed', error);
      said.end(stop.signal.aborted ? 'replaced' : retry(task, said.count() > 0));
    } finally {
      current = undefined;
      schedule();
    }
  }
  /** A job is dropped after three tries in a row that saved nothing. What a try saved is not drawn
      again, so one that saved something starts the count over. */
  function retry(task: Task, progressed: boolean) {
    const attempt = progressed ? 0 : task.attempt + 1;
    if (attempt > 2) {
      db.prepare('DELETE FROM jobs WHERE id=?').run(task.id);
      return 'dropped';
    }
    const ready = Date.now() + 3000 * Math.max(1, attempt);
    db.prepare('UPDATE jobs SET attempt=?,ready=? WHERE id=?').run(attempt, ready, task.id);
    return 'again';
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
async function head(deps: Deps, project: string, job: Job) {
  const now = await deps.designs.version(project, 'head');
  if (!now) return;
  const prior = (await deps.designs.named(project)).filter((v) => v.seq < now.seq).at(-1);
  const previous = prior?.id ?? (await deps.designs.versions(project, 2)).versions[1]?.id;
  job.about?.({ version: now.id, against: previous });
  if (previous) await compareHead(deps, { project, version: now.id, against: previous }, job);
  await fillAnalysis(deps, project, now.id, job);
}
async function compareHead(deps: Deps, { project, version, against: previous }: Pair, job: Job) {
  await renderPair(deps, { project, version, against: previous }, job);
  const { decisions } = await deps.designReviews.read(project);
  const earlier = new Map<string, Set<string>>();
  for (const d of decisions) {
    if (d.decision !== 'approved' || d.version === version || d.version === previous) continue;
    const screens = earlier.get(d.version) ?? new Set<string>();
    screens.add(d.screen);
    earlier.set(d.version, screens);
  }
  for (const [against, only] of earlier) {
    job.signal.throwIfAborted();
    await renderPair(deps, { project, version, against }, job, only);
  }
}
