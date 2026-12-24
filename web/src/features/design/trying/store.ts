/* The runs of trying content, by version and screen, in this page's memory only. One screen is tried
   at a time; the others wait. Nothing is sent to the server. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Design, ScreenDef } from '../model.js';
import { tryScreen, type Run } from './engine.js';

const NEW: Run = {
  state: 'waiting',
  fields: 0,
  total: 0,
  done: 0,
  now: '',
  breaks: [],
  unknown: [],
  unseen: [],
  reason: null,
};

/** One press of Try content; its results count until it is stopped. */
interface Job {
  key: string;
  stopped: boolean;
}

const runs = new Map<string, Run>();
const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
let queue: Promise<void> = Promise.resolve();

const keyOf = (version: string, screen: string) => `${version}|${screen}`;

const tell = () => {
  for (const changed of listeners) changed();
};

function put({ key, stopped }: Job, change: Partial<Run>) {
  const run = runs.get(key);
  if (!run || stopped) return;
  runs.set(key, { ...run, ...change });
  tell();
}

/** Said at once; the page being looked at is still finished before the next run. */
function stop(job: Job) {
  put(job, { state: 'stopped', now: '' });
  job.stopped = true;
  jobs.delete(job.key);
}

async function go(design: Design, screen: ScreenDef, job: Job) {
  if (job.stopped) return;
  try {
    await tryScreen(design, screen, { stopped: () => job.stopped, update: (change) => put(job, change) });
    put(job, { state: 'done', now: '' });
  } catch (error) {
    put(job, { state: 'failed', reason: (error as Error).message, now: '' });
  }
  if (jobs.get(job.key) === job) jobs.delete(job.key);
}

export function tryContent(design: Design, screen: ScreenDef) {
  const job: Job = { key: keyOf(design.versionId, screen.id), stopped: false };
  if (jobs.has(job.key)) return;
  // Another version's results are no longer looked at, and its runs would hold this one up.
  const isOld = (key: string) => !key.startsWith(`${design.versionId}|`);
  for (const old of [...jobs.values()]) if (isOld(old.key)) stop(old);
  for (const old of [...runs.keys()]) if (isOld(old)) runs.delete(old);
  jobs.set(job.key, job);
  runs.set(job.key, { ...NEW });
  tell();
  queue = queue.then(() => go(design, screen, job));
}

export function stopTrying(version: string, screen: string) {
  const job = jobs.get(keyOf(version, screen));
  if (job) stop(job);
}

let looking = 0;

/** Leaving the design ends what is tried for it; going from one of its views to another does not. */
export function useTryingEnds() {
  useEffect(() => {
    looking += 1;
    return () => {
      looking -= 1;
      setTimeout(() => {
        if (looking === 0) for (const job of [...jobs.values()]) stop(job);
      }, 1000);
    };
  }, []);
}

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

export const useRun = (version: string, screen: string): Run | undefined =>
  useSyncExternalStore(subscribe, () => runs.get(keyOf(version, screen)));
