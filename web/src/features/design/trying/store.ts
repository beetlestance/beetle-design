/* The runs of trying content, by version and screen. A few screens are tried at a time (`workers`);
   the others wait. Finished ones are kept in this browser until the design changes. Nothing is sent
   to the server. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Design, ScreenDef } from '../model.js';
import { workers } from '../workers.js';
import { tryScreen, type Run } from './engine.js';
import { keep, kept } from './kept.js';

const NEW: Run = {
  state: 'waiting',
  fields: 0,
  total: 0,
  done: 0,
  fieldsDone: 0,
  now: '',
  breaks: [],
  unknown: [],
  unseen: [],
  reason: null,
};

/** One press of Try content; its results count until it is stopped. */
interface Job {
  design: Design;
  screen: ScreenDef;
  stopped: boolean;
  close: (() => void) | undefined;
}

/** By version, then by screen; a version's map is replaced on every change, so it can be subscribed to. */
export type Runs = ReadonlyMap<string, Run>;

const NONE: Runs = new Map();
const versions = new Map<string, Runs>(kept());
const jobs = new Map<string, Job>();
const waiting: Job[] = [];
let going = 0;
const listeners = new Set<() => void>();

const keyOf = (version: string, screen: string) => `${version}|${screen}`;
const keyIn = ({ design, screen }: Job) => keyOf(design.versionId, screen.id);

const tell = () => {
  for (const changed of listeners) changed();
};

function set(version: string, screen: string, run: Run) {
  versions.set(version, new Map(versions.get(version) ?? NONE).set(screen, run));
}

function put(job: Job, change: Partial<Run>) {
  const { design, screen, stopped } = job;
  const run = versions.get(design.versionId)?.get(screen.id);
  if (!run || stopped) return;
  set(design.versionId, screen.id, { ...run, ...change });
  if (change.state === 'done' || change.state === 'stopped') keep(versions);
  tell();
}

/** Said at once, and its pages are taken away. */
function stop(job: Job) {
  put(job, { state: 'stopped', now: '' });
  job.stopped = true;
  jobs.delete(keyIn(job));
  const at = waiting.indexOf(job);
  if (at >= 0) waiting.splice(at, 1);
  job.close?.();
}

async function go(job: Job) {
  try {
    await tryScreen(job.design, job.screen, {
      stopped: () => job.stopped,
      update: (change) => put(job, change),
      onStop: (close) => (job.close = close),
    });
    put(job, { state: 'done', now: '' });
  } catch (error) {
    // One screen that cannot be tried, or whose page stops answering, does not stop the others.
    put(job, { state: 'failed', reason: (error as Error).message, now: '' });
  }
  if (jobs.get(keyIn(job)) === job) jobs.delete(keyIn(job));
}

/** Starts waiting screens while a place is free. */
function next() {
  while (going < workers()) {
    const job = waiting.shift();
    if (!job) return;
    going += 1;
    void go(job).finally(() => {
      going -= 1;
      next();
    });
  }
}

export function tryContent(design: Design, ...screens: ScreenDef[]) {
  // Another version's runs are no longer looked at, and would hold these up.
  for (const old of [...jobs.values()]) if (old.design.versionId !== design.versionId) stop(old);
  for (const screen of screens) {
    const job: Job = { design, screen, stopped: false, close: undefined };
    if (jobs.has(keyIn(job))) continue;
    jobs.set(keyIn(job), job);
    set(design.versionId, screen.id, { ...NEW });
    waiting.push(job);
  }
  tell();
  next();
}

export function stopTrying(version: string, screen: string) {
  const job = jobs.get(keyOf(version, screen));
  if (job) stop(job);
}

/** Waiting ones first, so that stopping one does not start the next. */
function stopEach(which: Job[]) {
  for (const job of [...which].sort((a, b) => Number(waiting.includes(b)) - Number(waiting.includes(a)))) stop(job);
}

export const stopAll = (version: string) =>
  stopEach([...jobs.values()].filter((job) => job.design.versionId === version));

let looking = 0;

/** Leaving the design ends what is tried for it; going from one of its views to another does not. */
export function useTryingEnds() {
  useEffect(() => {
    looking += 1;
    return () => {
      looking -= 1;
      setTimeout(() => {
        if (looking === 0) stopEach([...jobs.values()]);
      }, 1000);
    };
  }, []);
}

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

export const useRuns = (version: string): Runs => useSyncExternalStore(subscribe, () => versions.get(version) ?? NONE);

export const useRun = (version: string, screen: string): Run | undefined => useRuns(version).get(screen);
