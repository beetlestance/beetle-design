/* The runs of trying content, by version and screen, in this page's memory only. One screen is tried
   at a time; the others wait. Nothing is sent to the server. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Design, ScreenDef } from '../model.js';
import { tryScreen, type Run } from './engine.js';

const runs = new Map<string, Run>();
const stops = new Set<string>();
const listeners = new Set<() => void>();
let queue: Promise<void> = Promise.resolve();

const keyOf = (version: string, screen: string) => `${version}|${screen}`;

function put(key: string, change: Partial<Run>) {
  const run = runs.get(key);
  if (!run) return;
  runs.set(key, { ...run, ...change });
  for (const changed of listeners) changed();
}

const isGoing = (run: Run | undefined) => run?.state === 'waiting' || run?.state === 'running';

async function go(design: Design, screen: ScreenDef, key: string) {
  const stopped = () => stops.has(key);
  try {
    if (!stopped()) await tryScreen(design, screen, { stopped, update: (change) => put(key, change) });
    put(key, { state: stopped() ? 'stopped' : 'done', now: '' });
  } catch (error) {
    put(key, { state: stopped() ? 'stopped' : 'failed', reason: (error as Error).message, now: '' });
  }
}

export function tryContent(design: Design, screen: ScreenDef) {
  const key = keyOf(design.versionId, screen.id);
  if (isGoing(runs.get(key))) return;
  // Another version's results are no longer looked at.
  for (const old of runs.keys())
    if (!old.startsWith(`${design.versionId}|`) && !isGoing(runs.get(old))) runs.delete(old);
  stops.delete(key);
  runs.set(key, { state: 'waiting', fields: 0, total: 0, done: 0, now: '', breaks: [], unknown: [], reason: null });
  put(key, {});
  queue = queue.then(() => go(design, screen, key));
}

export const stopTrying = (version: string, screen: string) => void stops.add(keyOf(version, screen));

let looking = 0;

/** Leaving the design ends what is tried for it; going from one of its views to another does not. */
export function useTryingEnds() {
  useEffect(() => {
    looking += 1;
    return () => {
      looking -= 1;
      setTimeout(() => {
        if (looking === 0) for (const [key, run] of runs) if (isGoing(run)) stops.add(key);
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
